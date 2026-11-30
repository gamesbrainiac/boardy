import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import { hostname } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';

/** Contents of `<board>.lock`, written as JSON by the holder. */
export interface LockMetadata {
  pid: number;
  host: string;
  agent: string | null;
  /** ISO-8601 timestamp of acquisition. */
  acquiredAt: string;
}

/** Default for `BOARDY_LOCK_TIMEOUT`, in milliseconds. */
export const DEFAULT_LOCK_TIMEOUT_MS = 5000;
/** A lock older than this is considered abandoned and is broken. */
export const STALE_LOCK_MS = 30_000;
/** First backoff delay before jitter. */
export const BACKOFF_BASE_MS = 10;
/** Upper bound on a single backoff delay, jitter included. */
export const BACKOFF_CAP_MS = 250;

/** Read at call time so the platform-specific paths stay testable. */
const isWindows = (): boolean => process.platform === 'win32';
const WINDOWS_RENAME_RETRIES = 8;

/** Thrown when the lock cannot be acquired before the timeout elapses (CLI exit code 4). */
export class LockTimeoutError extends Error {
  override readonly name = 'LockTimeoutError';
  readonly lockPath: string;
  readonly timeoutMs: number;
  /** Metadata of the holder seen last, or null if it could not be read. */
  readonly holder: LockMetadata | null;

  constructor(lockPath: string, timeoutMs: number, holder: LockMetadata | null) {
    super(
      `could not acquire ${lockPath} within ${timeoutMs}ms; it is held by ${describeHolder(holder)}`,
    );
    this.lockPath = lockPath;
    this.timeoutMs = timeoutMs;
    this.holder = holder;
  }
}

/** Thrown when `BOARDY_LOCK_TIMEOUT` is not a non-negative integer (a usage error). */
export class InvalidLockTimeoutError extends Error {
  override readonly name = 'InvalidLockTimeoutError';
  readonly value: string;

  constructor(value: string) {
    super(`BOARDY_LOCK_TIMEOUT must be a non-negative integer of milliseconds, got "${value}"`);
    this.value = value;
  }
}

/** Path of the lock file for a board: the sibling `<board>.lock`. */
export function lockPathFor(boardPath: string): string {
  return `${boardPath}.lock`;
}

/**
 * Delay before retry number `attempt` (0-based): exponential from {@link BACKOFF_BASE_MS},
 * with ±50% jitter, capped at {@link BACKOFF_CAP_MS}.
 */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const exponent = Math.min(Math.max(0, Math.floor(attempt)), 30);
  const base = BACKOFF_BASE_MS * 2 ** exponent;
  const jittered = base * (0.5 + random());
  return Math.min(BACKOFF_CAP_MS, Math.max(0, Math.round(jittered)));
}

/** Read `BOARDY_LOCK_TIMEOUT` (milliseconds), defaulting to {@link DEFAULT_LOCK_TIMEOUT_MS}. */
export function resolveLockTimeout(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.BOARDY_LOCK_TIMEOUT;
  if (raw === undefined || raw.trim() === '') return DEFAULT_LOCK_TIMEOUT_MS;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) throw new InvalidLockTimeoutError(raw);
  return Number(trimmed);
}

export function serializeLockMetadata(metadata: LockMetadata): string {
  const { pid, host, agent, acquiredAt } = metadata;
  return `${JSON.stringify({ pid, host, agent, acquiredAt })}\n`;
}

/** Parse lock file contents; returns null for anything that is not complete, valid metadata. */
export function parseLockMetadata(text: string): LockMetadata | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { pid, host, agent, acquiredAt } = value as Record<string, unknown>;
  if (typeof pid !== 'number' || !Number.isInteger(pid)) return null;
  if (typeof host !== 'string') return null;
  if (agent !== null && typeof agent !== 'string') return null;
  if (typeof acquiredAt !== 'string' || Number.isNaN(Date.parse(acquiredAt))) return null;
  return { pid, host, agent, acquiredAt };
}

/** Human-readable description of a lock holder, used in warnings and errors. */
export function describeHolder(holder: LockMetadata | null): string {
  if (holder === null) return 'an unknown holder';
  const who = holder.agent === null ? 'an unnamed agent' : `agent "${holder.agent}"`;
  return `${who} (pid ${holder.pid} on ${holder.host}, since ${holder.acquiredAt})`;
}

export interface AcquireLockOptions {
  /** Agent id recorded in the lock metadata. */
  agent?: string | null;
  /** Give up after this many milliseconds; defaults to {@link resolveLockTimeout}. */
  timeoutMs?: number;
  /** Age after which a lock is broken; defaults to {@link STALE_LOCK_MS}. */
  staleMs?: number;
  /** Clock used for `acquiredAt` and staleness (e.g. `BOARDY_NOW`); defaults to `Date.now`. */
  now?: () => number;
  /** Random source for backoff jitter. */
  random?: () => number;
  /** Receives the warning emitted when a stale lock is broken; defaults to stderr. */
  onWarning?: (message: string) => void;
  /** Environment consulted for `BOARDY_LOCK_TIMEOUT` when `timeoutMs` is not given. */
  env?: NodeJS.ProcessEnv;
}

/** A held board lock. `release` is idempotent and never removes a lock owned by someone else. */
export interface BoardLock {
  readonly path: string;
  readonly metadata: LockMetadata;
  readonly released: boolean;
  release(): Promise<void>;
}

/** Identity of a specific lock file instance: its inode plus its exact contents. */
interface LockIdentity {
  dev: bigint;
  ino: bigint;
  content: string;
}

interface ObservedLock extends LockIdentity {
  metadata: LockMetadata | null;
  mtimeMs: number;
}

/**
 * Acquire the exclusive lock for `boardPath`, retrying with jittered backoff and breaking
 * abandoned locks. Throws {@link LockTimeoutError} when the timeout elapses.
 */
export async function acquireLock(
  boardPath: string,
  options: AcquireLockOptions = {},
): Promise<BoardLock> {
  const lockPath = lockPathFor(boardPath);
  const timeoutMs = options.timeoutMs ?? resolveLockTimeout(options.env);
  const staleMs = options.staleMs ?? STALE_LOCK_MS;
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;
  const warn = options.onWarning ?? ((message: string) => process.stderr.write(`${message}\n`));
  const deadline = performance.now() + timeoutMs;

  let lastHolder: LockMetadata | null = null;
  for (let attempt = 0; ; attempt++) {
    const metadata: LockMetadata = {
      pid: process.pid,
      host: hostname(),
      agent: options.agent ?? null,
      acquiredAt: new Date(now()).toISOString(),
    };
    const identity = await tryCreate(lockPath, metadata);
    if (identity !== null) return registerLock(lockPath, metadata, identity);

    // On Windows a lock that is pending deletion makes create fail although it cannot be read;
    // such a lock simply counts as contention.
    const observed = await observe(lockPath);
    if (observed !== null) {
      lastHolder = observed.metadata;
      if (isStale(observed, now(), staleMs)) {
        const outcome = await breakStaleLock(lockPath, observed, staleMs);
        if (outcome === 'removed') {
          warn(
            `boardy: warning: broke stale lock ${lockPath} held by ${describeHolder(observed.metadata)}`,
          );
          continue; // the name is free now: retry at once
        }
      }
    }

    const remaining = deadline - performance.now();
    if (remaining <= 0) throw new LockTimeoutError(lockPath, timeoutMs, lastHolder);
    await delay(Math.max(1, Math.min(backoffDelay(attempt, random), remaining)));
  }
}

/** Run `fn` while holding the board lock; the lock is released afterwards, also on throw. */
export async function withLock<T>(
  boardPath: string,
  options: AcquireLockOptions,
  fn: (lock: BoardLock) => Promise<T> | T,
): Promise<T> {
  const lock = await acquireLock(boardPath, options);
  let result: T;
  try {
    result = await fn(lock);
  } catch (error) {
    // Never let a release failure mask the original error.
    await lock.release().catch(() => {});
    throw error;
  }
  await lock.release();
  return result;
}

function isStale(observed: ObservedLock, nowMs: number, staleMs: number): boolean {
  if (observed.metadata !== null) {
    return nowMs - Date.parse(observed.metadata.acquiredAt) > staleMs;
  }
  // Unreadable metadata: either a holder that is still writing it or one that crashed before
  // finishing. Judge by the file's real modification time, not the injectable clock.
  return Date.now() - observed.mtimeMs > staleMs;
}

function isContention(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'EEXIST') return true;
  // Windows reports EPERM/EACCES when creating over a file that is pending deletion.
  return isWindows() && (code === 'EPERM' || code === 'EACCES');
}

function isWindowsBusy(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return isWindows() && (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY');
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

/** Create the lock file exclusively (O_CREAT|O_EXCL) and write its metadata. */
async function tryCreate(lockPath: string, metadata: LockMetadata): Promise<LockIdentity | null> {
  let handle: fs.promises.FileHandle;
  try {
    handle = await fs.promises.open(lockPath, 'wx');
  } catch (error) {
    if (isContention(error)) return null;
    throw error;
  }
  const content = serializeLockMetadata(metadata);
  try {
    await handle.writeFile(content, 'utf8');
    const stats = await handle.stat({ bigint: true });
    await handle.close();
    return { dev: stats.dev, ino: stats.ino, content };
  } catch (error) {
    await handle.close().catch(() => {});
    await fs.promises.unlink(lockPath).catch(() => {});
    throw error;
  }
}

async function observe(lockPath: string): Promise<ObservedLock | null> {
  try {
    const handle = await fs.promises.open(lockPath, 'r');
    try {
      const stats = await handle.stat({ bigint: true });
      const content = await handle.readFile('utf8');
      return {
        dev: stats.dev,
        ino: stats.ino,
        content,
        mtimeMs: Number(stats.mtimeMs),
        metadata: parseLockMetadata(content),
      };
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (isMissing(error) || isContention(error)) return null;
    throw error;
  }
}

function tombstonePath(path: string): string {
  return `${path}.${process.pid}.${randomBytes(6).toString('hex')}.tombstone`;
}

type RemoveOutcome = 'removed' | 'gone' | 'restored';

/** Path of the short-lived guard that serialises stale-lock breakers. */
export function breakGuardPathFor(lockPath: string): string {
  return `${lockPath}.break`;
}

/**
 * Break the stale lock instance `observed`.
 *
 * Breakers first take an exclusive guard file, then re-check, under the guard, that the lock file
 * is still that same stale instance (inode and contents) before moving it to a unique tombstone
 * and unlinking it. Without the guard, a breaker that observed the stale lock but was slow to act
 * could remove the fresh lock that a faster breaker had already created in its place.
 * Returns 'busy' when another breaker holds the guard.
 */
async function breakStaleLock(
  lockPath: string,
  observed: ObservedLock,
  staleMs: number,
): Promise<RemoveOutcome | 'busy' | 'changed'> {
  const guard = breakGuardPathFor(lockPath);
  let handle: fs.promises.FileHandle;
  try {
    handle = await fs.promises.open(guard, 'wx');
  } catch (error) {
    if (!isContention(error)) throw error;
    await discardIfOlderThan(guard, staleMs);
    return 'busy';
  }
  try {
    await handle.close();
    const current = await observe(lockPath);
    if (current === null) return 'gone';
    if (!sameInstance(current, observed)) return 'changed';
    return await removeIfIdentical(lockPath, observed);
  } finally {
    await discard(guard);
  }
}

function sameInstance(a: LockIdentity, b: LockIdentity): boolean {
  return a.dev === b.dev && a.ino === b.ino && a.content === b.content;
}

/** Remove a guard left behind by a breaker that died while holding it (judged by mtime). */
async function discardIfOlderThan(path: string, ageMs: number): Promise<void> {
  try {
    const stats = await fs.promises.stat(path);
    if (Date.now() - stats.mtimeMs > ageMs) await discard(path);
  } catch {
    // Gone already, or unreadable: the next attempt will find out.
  }
}

/** Rename to a unique tombstone, then unlink, so the name is free at once even on Windows. */
async function discard(path: string): Promise<void> {
  const tombstone = tombstonePath(path);
  try {
    await fs.promises.rename(path, tombstone);
  } catch {
    return; // already gone
  }
  await fs.promises.unlink(tombstone).catch(() => {});
}

/**
 * Remove the lock file only if it is still the exact instance described by `expected`.
 *
 * The file is first renamed to a unique tombstone, which is atomic: of several racing breakers
 * only one rename succeeds, the rest get ENOENT. The tombstone is then compared with `expected`;
 * if a new holder's lock was captured instead (it was replaced between our check and rename), it
 * is put back with a no-clobber hard link before the tombstone is unlinked.
 */
async function removeIfIdentical(lockPath: string, expected: LockIdentity): Promise<RemoveOutcome> {
  const tombstone = tombstonePath(lockPath);
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.promises.rename(lockPath, tombstone);
      break;
    } catch (error) {
      if (isMissing(error)) return 'gone';
      // Windows: a scanner or indexer may briefly hold the file open without delete sharing.
      if (!isWindowsBusy(error) || attempt >= WINDOWS_RENAME_RETRIES) throw error;
      await delay(backoffDelay(attempt));
    }
  }
  // The tombstone name is unique to us, so nobody else touches it from here on.
  const stats = await fs.promises.stat(tombstone, { bigint: true });
  const content = await fs.promises.readFile(tombstone, 'utf8');
  const identical = sameInstance({ dev: stats.dev, ino: stats.ino, content }, expected);
  if (!identical) {
    await fs.promises.link(tombstone, lockPath).catch(() => {});
  }
  await fs.promises.unlink(tombstone).catch(() => {});
  return identical ? 'removed' : 'restored';
}

/** Synchronous twin of {@link removeIfIdentical}, for `process.on('exit')`. */
function removeIfIdenticalSync(lockPath: string, expected: LockIdentity): void {
  const tombstone = tombstonePath(lockPath);
  try {
    fs.renameSync(lockPath, tombstone);
  } catch {
    return;
  }
  const stats = fs.statSync(tombstone, { bigint: true });
  const content = fs.readFileSync(tombstone, 'utf8');
  if (!sameInstance({ dev: stats.dev, ino: stats.ino, content }, expected)) {
    try {
      fs.linkSync(tombstone, lockPath);
    } catch {
      // A new holder already exists; nothing safe left to do.
    }
  }
  fs.unlinkSync(tombstone);
}

// ---------------------------------------------------------------------------------------------
// Release on exit / signal

interface HeldLock {
  path: string;
  identity: LockIdentity;
}

const held = new Set<HeldLock>();
// SIGBREAK only exists on Windows; listening for it elsewhere is harmless.
const EXIT_SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
let handlersInstalled = false;

/**
 * Synchronously release every lock this process holds. Installed automatically for
 * `process.on('exit')` and termination signals; also callable before a hard `process.exit`.
 */
export function releaseHeldLocksSync(): void {
  for (const lock of held) {
    try {
      removeIfIdenticalSync(lock.path, lock.identity);
    } catch {
      // Best effort while exiting; a leftover lock is broken once it is stale.
    }
  }
  held.clear();
  uninstallHandlers();
}

function onSignal(signal: NodeJS.Signals): void {
  releaseHeldLocksSync();
  // Re-raise with the default disposition when nobody else handles the signal, so the process
  // still terminates the way it would have without us.
  if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
}

function installHandlers(): void {
  if (handlersInstalled) return;
  handlersInstalled = true;
  process.on('exit', releaseHeldLocksSync);
  for (const signal of EXIT_SIGNALS) process.on(signal, onSignal);
}

function uninstallHandlers(): void {
  if (!handlersInstalled) return;
  handlersInstalled = false;
  process.off('exit', releaseHeldLocksSync);
  for (const signal of EXIT_SIGNALS) process.off(signal, onSignal);
}

function registerLock(path: string, metadata: LockMetadata, identity: LockIdentity): BoardLock {
  const entry: HeldLock = { path, identity };
  held.add(entry);
  installHandlers();
  let released = false;
  return {
    path,
    metadata,
    get released() {
      return released;
    },
    async release() {
      if (released) return;
      released = true;
      held.delete(entry);
      if (held.size === 0) uninstallHandlers();
      await removeIfIdentical(path, identity);
    },
  };
}

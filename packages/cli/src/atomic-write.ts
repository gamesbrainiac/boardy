import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

/** Error codes Windows returns while another process (antivirus, indexer) briefly holds a file. */
const WINDOWS_TRANSIENT_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);

export interface RenameRetryOptions {
  /** Platform whose rename semantics apply; defaults to `process.platform`. */
  platform?: NodeJS.Platform;
  /** Maximum number of retries after the first failure. */
  retries?: number;
  /** Delay before retry `n` (0-based) in milliseconds. */
  retryDelay?: (attempt: number) => number;
  /** Rename implementation (injectable for tests). */
  rename?: (from: string, to: string) => Promise<void>;
}

export interface AtomicWriteOptions extends RenameRetryOptions {
  /** Flush the directory entry after the rename on POSIX (default true). */
  syncDirectory?: boolean;
}

const DEFAULT_RENAME_RETRIES = 10;

/** True when a failed rename on `platform` is worth retrying. */
export function isTransientRenameError(error: unknown, platform: NodeJS.Platform): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return platform === 'win32' && code !== undefined && WINDOWS_TRANSIENT_CODES.has(code);
}

/**
 * `rename(from, to)`, replacing `to` if it exists. On Windows, Node's rename uses
 * `MoveFileEx(MOVEFILE_REPLACE_EXISTING)`, which replaces atomically but fails with
 * EPERM/EACCES/EBUSY while another process has the target open without delete sharing; those
 * failures are retried with a growing delay.
 */
export async function renameWithRetry(
  from: string,
  to: string,
  options: RenameRetryOptions = {},
): Promise<void> {
  const platform = options.platform ?? process.platform;
  const retries = options.retries ?? DEFAULT_RENAME_RETRIES;
  const retryDelay = options.retryDelay ?? ((attempt: number) => Math.min(20 * 2 ** attempt, 500));
  const rename = options.rename ?? fs.promises.rename;
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      if (attempt >= retries || !isTransientRenameError(error, platform)) throw error;
      await delay(retryDelay(attempt));
    }
  }
}

/** Temporary file name used for an atomic write of `target`, in the same directory. */
export function tempPathFor(target: string): string {
  const suffix = randomBytes(6).toString('hex');
  return join(dirname(target), `.${basename(target)}.${process.pid}.${suffix}.tmp`);
}

/**
 * Atomically replace `path` with `data`: write a temporary file in the same directory, fsync it,
 * then rename it over the target. Readers see either the old or the new contents, never a mix.
 * A symlinked target is resolved so the link itself is preserved; the existing file mode is kept.
 */
export async function atomicWriteFile(
  path: string,
  data: string | Uint8Array,
  options: AtomicWriteOptions = {},
): Promise<void> {
  const target = await resolveTarget(path);
  const mode = await existingMode(target);
  const temp = tempPathFor(target);
  const handle = await fs.promises.open(temp, 'wx', mode);
  try {
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(temp, target, options);
  } catch (error) {
    await fs.promises.unlink(temp).catch(() => {});
    throw error;
  }
  if ((options.syncDirectory ?? true) && (options.platform ?? process.platform) !== 'win32') {
    await syncDirectory(dirname(target));
  }
}

async function resolveTarget(path: string): Promise<string> {
  try {
    return await fs.promises.realpath(path);
  } catch {
    return path;
  }
}

async function existingMode(path: string): Promise<number> {
  try {
    return (await fs.promises.stat(path)).mode & 0o7777;
  } catch {
    return 0o666;
  }
}

async function syncDirectory(directory: string): Promise<void> {
  try {
    const handle = await fs.promises.open(directory, 'r');
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch {
    // Some filesystems do not support fsync on directories; durability is best effort there.
  }
}

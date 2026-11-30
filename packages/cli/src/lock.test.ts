import * as fs from 'node:fs';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  acquireLock,
  BACKOFF_BASE_MS,
  BACKOFF_CAP_MS,
  backoffDelay,
  breakGuardPathFor,
  DEFAULT_LOCK_TIMEOUT_MS,
  describeHolder,
  InvalidLockTimeoutError,
  type LockMetadata,
  LockTimeoutError,
  lockPathFor,
  parseLockMetadata,
  releaseHeldLocksSync,
  resolveLockTimeout,
  serializeLockMetadata,
  withLock,
} from './lock.js';
import { spawnWorker, srcModuleUrl } from './test-support/spawn-worker.js';

let dir: string;
let board: string;
let lockPath: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'boardy-lock-'));
  board = join(dir, 'plan.board.md');
  lockPath = lockPathFor(board);
  await writeFile(board, '# board\n');
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function metadata(overrides: Partial<LockMetadata> = {}): LockMetadata {
  return {
    pid: 999_999,
    host: 'elsewhere',
    agent: 'old-agent',
    acquiredAt: new Date().toISOString(),
    ...overrides,
  };
}

async function listTombstones(): Promise<string[]> {
  return (await readdir(dir)).filter((name) => name.endsWith('.tombstone'));
}

describe('backoffDelay', () => {
  it('starts at the base delay with ±50% jitter', () => {
    expect(backoffDelay(0, () => 0)).toBe(BACKOFF_BASE_MS * 0.5);
    expect(backoffDelay(0, () => 0.5)).toBe(BACKOFF_BASE_MS);
    expect(backoffDelay(0, () => 0.999_999)).toBe(BACKOFF_BASE_MS * 1.5);
  });

  it('grows exponentially', () => {
    const mid = () => 0.5;
    expect([0, 1, 2, 3].map((attempt) => backoffDelay(attempt, mid))).toEqual([10, 20, 40, 80]);
  });

  it('is capped, jitter included, even for huge attempt counts', () => {
    for (const attempt of [5, 6, 10, 100, 10_000]) {
      expect(backoffDelay(attempt, () => 0.999_999)).toBe(BACKOFF_CAP_MS);
      expect(backoffDelay(attempt, () => 0)).toBeLessThanOrEqual(BACKOFF_CAP_MS);
    }
  });

  it('stays within bounds for random jitter', () => {
    for (let attempt = 0; attempt < 12; attempt++) {
      for (let i = 0; i < 50; i++) {
        const value = backoffDelay(attempt);
        const nominal = BACKOFF_BASE_MS * 2 ** attempt;
        expect(value).toBeGreaterThanOrEqual(Math.min(BACKOFF_CAP_MS, Math.floor(nominal * 0.5)));
        expect(value).toBeLessThanOrEqual(Math.min(BACKOFF_CAP_MS, Math.ceil(nominal * 1.5)));
      }
    }
  });

  it('treats negative attempts as the first attempt', () => {
    expect(backoffDelay(-3, () => 0.5)).toBe(BACKOFF_BASE_MS);
  });
});

describe('resolveLockTimeout', () => {
  it('defaults to 5000ms', () => {
    expect(resolveLockTimeout({})).toBe(DEFAULT_LOCK_TIMEOUT_MS);
    expect(DEFAULT_LOCK_TIMEOUT_MS).toBe(5000);
    expect(resolveLockTimeout({ BOARDY_LOCK_TIMEOUT: '  ' })).toBe(DEFAULT_LOCK_TIMEOUT_MS);
  });

  it('reads BOARDY_LOCK_TIMEOUT in milliseconds', () => {
    expect(resolveLockTimeout({ BOARDY_LOCK_TIMEOUT: '200' })).toBe(200);
    expect(resolveLockTimeout({ BOARDY_LOCK_TIMEOUT: ' 0 ' })).toBe(0);
  });

  it.each(['-1', '1.5', 'abc', '10ms'])('rejects %j', (value) => {
    expect(() => resolveLockTimeout({ BOARDY_LOCK_TIMEOUT: value })).toThrow(
      InvalidLockTimeoutError,
    );
  });
});

describe('lock metadata', () => {
  it('round-trips { pid, host, agent, acquiredAt } as JSON', () => {
    const meta = metadata();
    const text = serializeLockMetadata({ ...meta, extra: true } as LockMetadata);
    expect(JSON.parse(text)).toEqual(meta);
    expect(parseLockMetadata(text)).toEqual(meta);
    expect(parseLockMetadata(serializeLockMetadata(metadata({ agent: null })))?.agent).toBeNull();
  });

  it.each([
    ['empty', ''],
    ['truncated', '{"pid":1,"ho'],
    ['not an object', '42'],
    ['null', 'null'],
    ['fractional pid', '{"pid":1.5,"host":"h","agent":"a","acquiredAt":"2026-01-01T00:00:00Z"}'],
    ['missing host', '{"pid":1,"agent":"a","acquiredAt":"2026-01-01T00:00:00Z"}'],
    ['numeric agent', '{"pid":1,"host":"h","agent":7,"acquiredAt":"2026-01-01T00:00:00Z"}'],
    ['bad date', '{"pid":1,"host":"h","agent":"a","acquiredAt":"yesterday"}'],
  ])('rejects %s contents', (_label, text) => {
    expect(parseLockMetadata(text)).toBeNull();
  });

  it('describes holders for messages', () => {
    expect(describeHolder(null)).toBe('an unknown holder');
    expect(describeHolder(metadata({ agent: null }))).toContain('an unnamed agent');
    const text = describeHolder(metadata({ agent: 'a', pid: 12, host: 'h' }));
    expect(text).toContain('agent "a"');
    expect(text).toContain('pid 12 on h');
  });
});

describe('acquireLock', () => {
  it('creates <board>.lock exclusively with JSON metadata and removes it on release', async () => {
    const lock = await acquireLock(board, {
      agent: 'a',
      now: () => Date.parse('2026-11-30T21:00:00Z'),
    });
    expect(lock.path).toBe(`${board}.lock`);
    const meta = parseLockMetadata(await readFile(lockPath, 'utf8'));
    expect(meta).toEqual({
      pid: process.pid,
      host: hostname(),
      agent: 'a',
      acquiredAt: '2026-11-30T21:00:00.000Z',
    });
    expect(lock.metadata).toEqual(meta);
    expect(lock.released).toBe(false);
    await lock.release();
    await lock.release(); // idempotent
    expect(lock.released).toBe(true);
    expect(existsSync(lockPath)).toBe(false);
    expect(await listTombstones()).toEqual([]);
  });

  it('records a null agent when none is given', async () => {
    const lock = await acquireLock(board, { timeoutMs: 0 });
    expect(lock.metadata.agent).toBeNull();
    await lock.release();
  });

  it('times out with jittered retries while a fresh lock is held', async () => {
    const holder = await acquireLock(board, { agent: 'holder' });
    const started = performance.now();
    const error = await acquireLock(board, { agent: 'b', timeoutMs: 200 }).catch((e) => e);
    const elapsed = performance.now() - started;
    expect(error).toBeInstanceOf(LockTimeoutError);
    expect(error.timeoutMs).toBe(200);
    expect(error.lockPath).toBe(lockPath);
    expect(error.holder.agent).toBe('holder');
    expect(error.message).toContain('agent "holder"');
    expect(elapsed).toBeGreaterThanOrEqual(195);
    expect(elapsed).toBeLessThan(200 + BACKOFF_CAP_MS + 300);
    // The holder's lock is untouched.
    expect(parseLockMetadata(await readFile(lockPath, 'utf8'))?.agent).toBe('holder');
    await holder.release();
  });

  it('honours BOARDY_LOCK_TIMEOUT from the given environment', async () => {
    const holder = await acquireLock(board, {});
    const error = await acquireLock(board, { env: { BOARDY_LOCK_TIMEOUT: '0' } }).catch((e) => e);
    expect(error).toBeInstanceOf(LockTimeoutError);
    expect(error.timeoutMs).toBe(0);
    await holder.release();
  });

  it('acquires as soon as the holder releases', async () => {
    const holder = await acquireLock(board, { agent: 'holder' });
    setTimeout(() => void holder.release(), 50);
    const lock = await acquireLock(board, { agent: 'b', timeoutMs: 2000 });
    expect(lock.metadata.agent).toBe('b');
    await lock.release();
  });

  it('breaks a lock older than 30 seconds and warns naming the previous holder', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const warnings: string[] = [];
    const lock = await acquireLock(board, {
      agent: 'a',
      timeoutMs: 0,
      onWarning: (m) => warnings.push(m),
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('agent "old-agent"');
    expect(warnings[0]).toContain('stale lock');
    expect(parseLockMetadata(await readFile(lockPath, 'utf8'))?.agent).toBe('a');
    await lock.release();
    expect(await listTombstones()).toEqual([]);
  });

  it('judges staleness with the injected clock (BOARDY_NOW)', async () => {
    await writeFile(lockPath, serializeLockMetadata(metadata()));
    const warnings: string[] = [];
    const lock = await acquireLock(board, {
      timeoutMs: 0,
      now: () => Date.now() + 60_000,
      onWarning: (m) => warnings.push(m),
    });
    expect(warnings).toHaveLength(1);
    await lock.release();
  });

  it('does not break a lock younger than the stale threshold', async () => {
    const recent = metadata({ acquiredAt: new Date(Date.now() - 20_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(recent));
    await expect(acquireLock(board, { timeoutMs: 50 })).rejects.toBeInstanceOf(LockTimeoutError);
    expect(await readFile(lockPath, 'utf8')).toBe(serializeLockMetadata(recent));
  });

  it('writes the default warning to stderr', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const original = process.stderr.write;
    const written: string[] = [];
    process.stderr.write = ((chunk: string) => {
      written.push(String(chunk));
      return true;
    }) as typeof process.stderr.write;
    try {
      const lock = await acquireLock(board, { timeoutMs: 0 });
      await lock.release();
    } finally {
      process.stderr.write = original;
    }
    expect(written.join('')).toMatch(/warning: broke stale lock .* held by agent "old-agent"/);
  });

  it('treats unreadable metadata as fresh until the file itself is old', async () => {
    await writeFile(lockPath, '');
    const error = await acquireLock(board, { timeoutMs: 30 }).catch((e) => e);
    expect(error).toBeInstanceOf(LockTimeoutError);
    expect(error.holder).toBeNull();

    const past = new Date(Date.now() - 60_000);
    await utimes(lockPath, past, past);
    const warnings: string[] = [];
    const lock = await acquireLock(board, { timeoutMs: 0, onWarning: (m) => warnings.push(m) });
    expect(warnings[0]).toContain('an unknown holder');
    await lock.release();
  });

  it('lets exactly one of several racing acquirers break a stale lock (tombstone race)', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const warnings: string[] = [];
    const holders: string[] = [];
    let inside = 0;
    await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        withLock(
          board,
          { agent: `w${i}`, timeoutMs: 5000, onWarning: (m) => warnings.push(m) },
          async (lock) => {
            inside++;
            expect(inside).toBe(1);
            holders.push(lock.metadata.agent ?? '');
            await new Promise((r) => setTimeout(r, 2));
            inside--;
          },
        ),
      ),
    );
    expect(warnings).toHaveLength(1);
    expect(holders.sort()).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5']);
    expect(existsSync(lockPath)).toBe(false);
    expect(await listTombstones()).toEqual([]);
  });

  it('release never removes a lock that now belongs to someone else', async () => {
    const lock = await acquireLock(board, { agent: 'a' });
    // Simulate our lock having been broken and re-acquired by another process.
    await rm(lockPath);
    const theirs = serializeLockMetadata(metadata({ agent: 'b' }));
    await writeFile(lockPath, theirs);
    await lock.release();
    expect(await readFile(lockPath, 'utf8')).toBe(theirs);
    expect(await listTombstones()).toEqual([]);
  });

  it('release tolerates a lock file that has already vanished', async () => {
    const lock = await acquireLock(board, {});
    await rm(lockPath);
    await expect(lock.release()).resolves.toBeUndefined();
  });

  it('propagates unexpected filesystem errors', async () => {
    await expect(
      acquireLock(join(dir, 'missing', 'x.board.md'), { timeoutMs: 0 }),
    ).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await mkdir(lockPath);
    await expect(acquireLock(board, { timeoutMs: 0 })).rejects.toBeInstanceOf(Error);
  });
});

describe('stale-break guard', () => {
  it('waits while another breaker holds the guard', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    await writeFile(breakGuardPathFor(lockPath), '');
    await expect(acquireLock(board, { timeoutMs: 60 })).rejects.toBeInstanceOf(LockTimeoutError);
    expect(await readFile(lockPath, 'utf8')).toBe(serializeLockMetadata(old));
  });

  it('discards a guard abandoned by a crashed breaker', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const guard = breakGuardPathFor(lockPath);
    await writeFile(guard, '');
    const past = new Date(Date.now() - 60_000);
    await utimes(guard, past, past);
    const warnings: string[] = [];
    const lock = await acquireLock(board, { timeoutMs: 2000, onWarning: (m) => warnings.push(m) });
    expect(warnings).toHaveLength(1);
    expect(existsSync(guard)).toBe(false);
    await lock.release();
    expect(await listTombstones()).toEqual([]);
  });
});

describe('release on exit and signals', () => {
  it('releaseHeldLocksSync removes every lock this process holds', async () => {
    const other = join(dir, 'other.board.md');
    const a = await acquireLock(board, {});
    const b = await acquireLock(other, {});
    releaseHeldLocksSync();
    expect(existsSync(lockPath)).toBe(false);
    expect(existsSync(lockPathFor(other))).toBe(false);
    await a.release();
    await b.release();
    expect(await listTombstones()).toEqual([]);
  });

  it('releaseHeldLocksSync leaves a lock that now belongs to someone else', async () => {
    await acquireLock(board, {});
    await rm(lockPath);
    const theirs = serializeLockMetadata(metadata({ agent: 'b' }));
    await writeFile(lockPath, theirs);
    releaseHeldLocksSync();
    expect(await readFile(lockPath, 'utf8')).toBe(theirs);
    expect(await listTombstones()).toEqual([]);
  });

  it('releases on a termination signal and defers to other signal listeners', async () => {
    const other = () => {};
    process.on('SIGTERM', other);
    try {
      await acquireLock(board, {});
      expect(process.listenerCount('SIGTERM')).toBe(2);
      process.emit('SIGTERM', 'SIGTERM');
      expect(existsSync(lockPath)).toBe(false);
      expect(process.listenerCount('SIGTERM')).toBe(1);
    } finally {
      process.off('SIGTERM', other);
    }
  });

  it('installs exit handlers only while a lock is held', async () => {
    const before = process.listenerCount('exit');
    const lock = await acquireLock(board, {});
    expect(process.listenerCount('exit')).toBe(before + 1);
    await lock.release();
    expect(process.listenerCount('exit')).toBe(before);
  });
});

describe('filesystem edge cases', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function pretendPlatform(platform: NodeJS.Platform): void {
    const original = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { value: platform, configurable: true });
    onTestFinished(() => {
      if (original) Object.defineProperty(process, 'platform', original);
    });
  }

  it('removes a half-created lock when writing its metadata fails', async () => {
    const realOpen = fs.promises.open;
    vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      const handle = await realOpen(...(args as Parameters<typeof realOpen>));
      if (args[1] === 'wx') {
        handle.writeFile = () =>
          Promise.reject(Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' }));
      }
      return handle;
    });
    await expect(acquireLock(board, { timeoutMs: 0 })).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(existsSync(lockPath)).toBe(false);
  });

  it('treats Windows EPERM on exclusive create (delete pending) as contention', async () => {
    pretendPlatform('win32');
    const realOpen = fs.promises.open;
    vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      if (args[1] === 'wx') throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      return realOpen(...(args as Parameters<typeof realOpen>));
    });
    await expect(acquireLock(board, { timeoutMs: 20 })).rejects.toBeInstanceOf(LockTimeoutError);
  });

  it('does not treat EPERM on exclusive create as contention on POSIX', async () => {
    pretendPlatform('linux');
    vi.spyOn(fs.promises, 'open').mockRejectedValue(
      Object.assign(new Error('EPERM'), { code: 'EPERM' }),
    );
    await expect(acquireLock(board, { timeoutMs: 20 })).rejects.toMatchObject({ code: 'EPERM' });
  });

  it('retries a release rename that Windows reports as busy', async () => {
    const lock = await acquireLock(board, {});
    pretendPlatform('win32');
    const realRename = fs.promises.rename;
    let failures = 0;
    vi.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => {
      if (failures++ < 2) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      return realRename(from, to);
    });
    await lock.release();
    expect(failures).toBe(3);
    expect(existsSync(lockPath)).toBe(false);
  });

  it('surfaces a non-transient release failure', async () => {
    const lock = await acquireLock(board, {});
    pretendPlatform('linux');
    vi.spyOn(fs.promises, 'rename').mockRejectedValueOnce(
      Object.assign(new Error('EBUSY'), { code: 'EBUSY' }),
    );
    await expect(lock.release()).rejects.toMatchObject({ code: 'EBUSY' });
    vi.restoreAllMocks();
    releaseHeldLocksSync();
    await rm(lockPath, { force: true });
  });

  it('re-checks the stale lock under the guard and backs off if it changed', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const fresh = serializeLockMetadata(metadata({ agent: 'fresh' }));
    const realOpen = fs.promises.open;
    vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      // Another breaker replaces the stale lock right after we observed it.
      if (args[0] === breakGuardPathFor(lockPath)) {
        await rm(lockPath);
        await writeFile(lockPath, fresh);
      }
      return realOpen(...(args as Parameters<typeof realOpen>));
    });
    const warnings: string[] = [];
    const error = await acquireLock(board, {
      timeoutMs: 30,
      onWarning: (m) => warnings.push(m),
    }).catch((e) => e);
    expect(error).toBeInstanceOf(LockTimeoutError);
    expect(warnings).toEqual([]);
    expect(await readFile(lockPath, 'utf8')).toBe(fresh);
  });

  it('retries at once when the stale lock vanished before the guard was taken', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const realOpen = fs.promises.open;
    vi.spyOn(fs.promises, 'open').mockImplementation(async (...args) => {
      if (args[0] === breakGuardPathFor(lockPath)) await rm(lockPath, { force: true });
      return realOpen(...(args as Parameters<typeof realOpen>));
    });
    const warnings: string[] = [];
    const lock = await acquireLock(board, { timeoutMs: 1000, onWarning: (m) => warnings.push(m) });
    expect(warnings).toEqual([]);
    await lock.release();
  });
});

describe('withLock', () => {
  it('returns the callback result and releases', async () => {
    await expect(withLock(board, {}, () => 42)).resolves.toBe(42);
    expect(existsSync(lockPath)).toBe(false);
  });

  it('releases the lock when the callback throws', async () => {
    const failure = new Error('boom');
    await expect(
      withLock(board, { agent: 'a' }, () => {
        expect(existsSync(lockPath)).toBe(true);
        throw failure;
      }),
    ).rejects.toBe(failure);
    expect(existsSync(lockPath)).toBe(false);
  });

  it('keeps the original error even if releasing fails', async () => {
    const failure = new Error('boom');
    let realRelease: (() => Promise<void>) | undefined;
    await expect(
      withLock(board, {}, async (lock) => {
        realRelease = lock.release.bind(lock);
        (lock as { release: () => Promise<void> }).release = () =>
          Promise.reject(new Error('release failed'));
        throw failure;
      }),
    ).rejects.toBe(failure);
    await realRelease?.();
    expect(existsSync(lockPath)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Multi-process behaviour: real Node subprocesses importing this module.

const LOCK_URL = srcModuleUrl('lock.ts');

const CONTENDER = `
import { readFile, writeFile, access } from 'node:fs/promises';
const [lockUrl, board, counter, go, agent, iterations] = process.argv.slice(1);
const { withLock } = await import(lockUrl);
const warnings = [];
process.stdout.write('ready\\n');
for (;;) { try { await access(go); break; } catch { await new Promise((r) => setTimeout(r, 1)); } }
for (let i = 0; i < Number(iterations); i++) {
  await withLock(board, { agent, timeoutMs: 20000, onWarning: (m) => warnings.push(m) }, async () => {
    const n = Number(await readFile(counter, 'utf8'));
    await new Promise((r) => setTimeout(r, 1));
    await writeFile(counter, String(n + 1));
  });
}
process.stdout.write(JSON.stringify({ warnings }) + '\\n');
`;

const HOLDER = `
const [lockUrl, board, mode] = process.argv.slice(1);
const { acquireLock } = await import(lockUrl);
await acquireLock(board, { agent: 'child' });
process.stdout.write('held\\n');
if (mode === 'exit') process.exit(0);
if (mode === 'throw') throw new Error('crash while holding the lock');
setInterval(() => {}, 1000);
`;

describe('across processes', () => {
  async function runContenders(count: number, iterations: number) {
    const counter = join(dir, 'counter');
    const go = join(dir, 'go');
    await writeFile(counter, '0');
    const workers = Array.from({ length: count }, (_, i) =>
      spawnWorker(CONTENDER, [LOCK_URL, board, counter, go, `agent-${i}`, String(iterations)]),
    );
    await Promise.all(workers.map((w) => w.waitFor('ready')));
    await writeFile(go, '');
    const results = await Promise.all(workers.map((w) => w.done));
    for (const result of results) expect(result, result.stderr).toMatchObject({ code: 0 });
    const warnings = results.flatMap(
      (r) => (JSON.parse(r.stdout.split('\n')[1] ?? '{}') as { warnings: string[] }).warnings,
    );
    return { total: Number(await readFile(counter, 'utf8')), warnings };
  }

  it('serialises read-modify-write across 8 processes', async () => {
    const { total, warnings } = await runContenders(8, 10);
    expect(total).toBe(80);
    expect(warnings).toEqual([]);
    expect(existsSync(lockPath)).toBe(false);
  }, 60_000);

  it('lets exactly one of 8 racing processes break a stale lock (tombstone race)', async () => {
    const old = metadata({ acquiredAt: new Date(Date.now() - 60_000).toISOString() });
    await writeFile(lockPath, serializeLockMetadata(old));
    const { total, warnings } = await runContenders(8, 3);
    expect(total).toBe(24);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('agent "old-agent"');
    expect(existsSync(lockPath)).toBe(false);
    expect(await listTombstones()).toEqual([]);
  }, 60_000);

  it('releases the lock when the holder calls process.exit', async () => {
    const worker = spawnWorker(HOLDER, [LOCK_URL, board, 'exit']);
    const result = await worker.done;
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('held');
    expect(existsSync(lockPath)).toBe(false);
  }, 30_000);

  it('releases the lock when the holder dies from an uncaught error', async () => {
    const result = await spawnWorker(HOLDER, [LOCK_URL, board, 'throw']).done;
    expect(result.code).not.toBe(0);
    expect(result.stdout).toContain('held');
    expect(existsSync(lockPath)).toBe(false);
  }, 30_000);

  it.skipIf(process.platform === 'win32')(
    'releases the lock on SIGTERM and SIGINT and still dies by that signal',
    async () => {
      for (const signal of ['SIGTERM', 'SIGINT'] as const) {
        const worker = spawnWorker(HOLDER, [LOCK_URL, board, 'hold']);
        await worker.waitFor('held');
        expect(existsSync(lockPath)).toBe(true);
        worker.child.kill(signal);
        const result = await worker.done;
        expect(result.signal).toBe(signal);
        expect(existsSync(lockPath)).toBe(false);
      }
    },
    30_000,
  );

  it('times out against a live holder in another process', async () => {
    const worker = spawnWorker(HOLDER, [LOCK_URL, board, 'hold']);
    await worker.waitFor('held');
    const error = await acquireLock(board, { env: { BOARDY_LOCK_TIMEOUT: '200' } }).catch((e) => e);
    expect(error).toBeInstanceOf(LockTimeoutError);
    expect(error.holder.pid).toBe(worker.child.pid);
    worker.child.kill();
    await worker.done;
  }, 30_000);
});

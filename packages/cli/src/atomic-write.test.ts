import { chmod, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  atomicWriteFile,
  isTransientRenameError,
  renameWithRetry,
  tempPathFor,
} from './atomic-write.js';
import { spawnWorker, srcModuleUrl } from './test-support/spawn-worker.js';

let dir: string;
let board: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'boardy-write-'));
  board = join(dir, 'plan.board.md');
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function errno(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(code), { code });
}

const isWindows = process.platform === 'win32';

describe('tempPathFor', () => {
  it('is a unique hidden sibling of the target', () => {
    const a = tempPathFor(board);
    const b = tempPathFor(board);
    expect(a).not.toBe(b);
    expect(a.startsWith(join(dir, `.plan.board.md.${process.pid}.`))).toBe(true);
    expect(a.endsWith('.tmp')).toBe(true);
  });
});

describe('atomicWriteFile', () => {
  it('creates a new file', async () => {
    await atomicWriteFile(board, 'hello\n');
    expect(await readFile(board, 'utf8')).toBe('hello\n');
    expect(await readdir(dir)).toEqual(['plan.board.md']);
  });

  it('replaces an existing file and leaves no temp files', async () => {
    await writeFile(board, 'old contents that are longer than the new ones');
    await atomicWriteFile(board, new TextEncoder().encode('new'));
    expect(await readFile(board, 'utf8')).toBe('new');
    expect(await readdir(dir)).toEqual(['plan.board.md']);
  });

  it.skipIf(isWindows)('keeps the existing file mode', async () => {
    await writeFile(board, 'x');
    await chmod(board, 0o640);
    await atomicWriteFile(board, 'y');
    expect((await stat(board)).mode & 0o777).toBe(0o640);
  });

  it.skipIf(isWindows)('writes through a symlink instead of replacing it', async () => {
    const real = join(dir, 'real.board.md');
    await writeFile(real, 'x');
    await symlink(real, board);
    await atomicWriteFile(board, 'y');
    expect(await readFile(real, 'utf8')).toBe('y');
    expect((await import('node:fs')).lstatSync(board).isSymbolicLink()).toBe(true);
  });

  it('removes the temp file and rethrows when the rename fails', async () => {
    await writeFile(board, 'old');
    const failure = errno('EXDEV');
    await expect(
      atomicWriteFile(board, 'new', { rename: () => Promise.reject(failure) }),
    ).rejects.toBe(failure);
    expect(await readFile(board, 'utf8')).toBe('old');
    expect(await readdir(dir)).toEqual(['plan.board.md']);
  });

  it('can skip the directory fsync', async () => {
    await atomicWriteFile(board, 'a', { syncDirectory: false });
    await atomicWriteFile(board, 'b', { platform: 'win32' });
    expect(await readFile(board, 'utf8')).toBe('b');
  });
});

describe('renameWithRetry', () => {
  it.each(['EPERM', 'EACCES', 'EBUSY'])(
    'retries %s on Windows until the rename succeeds',
    async (code) => {
      const rename = vi
        .fn<(from: string, to: string) => Promise<void>>()
        .mockRejectedValueOnce(errno(code))
        .mockRejectedValueOnce(errno(code))
        .mockResolvedValue(undefined);
      await renameWithRetry('a', 'b', { platform: 'win32', rename, retryDelay: () => 0 });
      expect(rename).toHaveBeenCalledTimes(3);
      expect(rename).toHaveBeenLastCalledWith('a', 'b');
    },
  );

  it('gives up on Windows after the retry budget', async () => {
    const failure = errno('EPERM');
    const rename = vi.fn(() => Promise.reject(failure));
    await expect(
      renameWithRetry('a', 'b', { platform: 'win32', rename, retries: 3, retryDelay: () => 0 }),
    ).rejects.toBe(failure);
    expect(rename).toHaveBeenCalledTimes(4);
  });

  it('uses a growing default delay', async () => {
    const rename = vi
      .fn<(from: string, to: string) => Promise<void>>()
      .mockRejectedValueOnce(errno('EBUSY'))
      .mockResolvedValue(undefined);
    await renameWithRetry('a', 'b', { platform: 'win32', rename });
    expect(rename).toHaveBeenCalledTimes(2);
  });

  it('does not retry the same codes on POSIX, nor other errors anywhere', async () => {
    for (const [platform, code] of [
      ['linux', 'EPERM'],
      ['darwin', 'EACCES'],
      ['win32', 'ENOENT'],
    ] as const) {
      const failure = errno(code);
      const rename = vi.fn(() => Promise.reject(failure));
      await expect(renameWithRetry('a', 'b', { platform, rename })).rejects.toBe(failure);
      expect(rename).toHaveBeenCalledTimes(1);
    }
  });

  it('classifies transient errors', () => {
    expect(isTransientRenameError(errno('EBUSY'), 'win32')).toBe(true);
    expect(isTransientRenameError(errno('EBUSY'), 'linux')).toBe(false);
    expect(isTransientRenameError(new Error('no code'), 'win32')).toBe(false);
    expect(isTransientRenameError(null, 'win32')).toBe(false);
  });
});

const WRITER = `
const [writeUrl, board, a, b, iterations] = process.argv.slice(1);
const { atomicWriteFile } = await import(writeUrl);
const contents = [a, b].map((ch, i) => ch.repeat(200_000 + i * 100_000));
for (let i = 0; i < Number(iterations); i++) await atomicWriteFile(board, contents[i % 2]);
process.stdout.write('done\\n');
`;

describe('across processes', () => {
  it('readers never observe a partially written file', async () => {
    const versions = new Set(['a'.repeat(200_000), 'b'.repeat(300_000)]);
    await writeFile(board, 'a'.repeat(200_000));
    const writer = spawnWorker(WRITER, [srcModuleUrl('atomic-write.ts'), board, 'a', 'b', '200']);
    let finished = false;
    void writer.done.then(() => {
      finished = true;
    });
    let reads = 0;
    while (!finished) {
      const text = await readFile(board, 'utf8');
      expect(versions.has(text)).toBe(true);
      reads++;
    }
    const result = await writer.done;
    expect(result, result.stderr).toMatchObject({ code: 0 });
    expect(reads).toBeGreaterThan(0);
    expect((await readdir(dir)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  }, 60_000);
});

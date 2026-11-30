import {
  type FSWatcher,
  mkdtempSync,
  renameSync,
  rmSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type FileState, type LiveFile, watchFile } from './live-file.js';

const open: LiveFile[] = [];
afterEach(() => {
  for (const l of open.splice(0)) l.close();
});

const setup = (initial?: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'boardy-live-'));
  const path = join(dir, 'plan.board.md');
  if (initial !== undefined) writeFileSync(path, initial);
  const live = watchFile(path, 20);
  open.push(live);
  const seen: FileState[] = [];
  live.subscribe((s) => seen.push(s));
  return { dir, path, live, seen };
};

// fs.watch delivery can lag far behind the 100ms debounce on a loaded machine, so positive
// waits use a generous timeout and negative checks wait well past the debounce window.
const WAIT = { timeout: 5000, interval: 25 };
const QUIET_MS = 400;

describe('watchFile', () => {
  it('reads the initial state', () => {
    expect(setup('a').live.current()).toEqual({ kind: 'content', text: 'a' });
    expect(setup().live.current()).toEqual({ kind: 'missing' });
  });

  it('follows atomic rename, delete and recreate, ignoring sibling files', async () => {
    const { dir, path, seen } = setup('one');
    writeFileSync(join(dir, 'other.txt'), 'x');
    writeFileSync(join(dir, 'tmp'), 'two');
    renameSync(join(dir, 'tmp'), path);
    await vi.waitFor(() => expect(seen).toEqual([{ kind: 'content', text: 'two' }]), WAIT);
    unlinkSync(path);
    await vi.waitFor(() => expect(seen.at(-1)).toEqual({ kind: 'missing' }), WAIT);
    writeFileSync(path, 'three');
    await vi.waitFor(() => expect(seen.at(-1)).toEqual({ kind: 'content', text: 'three' }), WAIT);
    expect(seen).toHaveLength(3);
    rmSync(dir, { recursive: true, force: true });
  });

  it('collapses a burst into one push and skips unchanged content', async () => {
    const { path, seen } = setup('v0');
    for (let i = 1; i <= 5; i++) writeFileSync(path, `v${i}`);
    await vi.waitFor(() => expect(seen).toEqual([{ kind: 'content', text: 'v5' }]), WAIT);
    // Touch without changing bytes: new mtime, same text, so nothing is emitted.
    utimesSync(path, new Date(), new Date(Date.now() + 5000));
    await new Promise((r) => setTimeout(r, QUIET_MS));
    expect(seen).toHaveLength(1);
  });

  it('stops after close', async () => {
    const { path, live, seen } = setup('a');
    live.close();
    writeFileSync(path, 'b');
    await new Promise((r) => setTimeout(r, QUIET_MS));
    expect(seen).toEqual([]);
  });
});

describe('watchFile safety poll', () => {
  it('surfaces a change even when no fs event is delivered', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'boardy-poll-'));
    const path = join(dir, 'b.board.md');
    writeFileSync(path, 'one');
    // A watcher that never reports anything: only the safety poll can notice the change.
    const deaf = () =>
      ({
        close() {},
        on() {
          return this;
        },
      }) as unknown as FSWatcher;
    const live = watchFile(path, 10, 50, deaf);
    const seen: FileState[] = [];
    live.subscribe((s) => seen.push(s));
    writeFileSync(path, 'two');
    await vi.waitFor(() => expect(seen.at(-1)).toEqual({ kind: 'content', text: 'two' }), WAIT);
    live.close();
    rmSync(dir, { recursive: true, force: true });
  });
});

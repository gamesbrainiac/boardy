import { type FSWatcher, readFileSync, statSync, watch } from 'node:fs';
import { basename, dirname } from 'node:path';

/** What the watched path holds right now, as last observed. */
export type FileState = { kind: 'content'; text: string } | { kind: 'missing' };

export interface LiveFile {
  /** The latest observed state. */
  current(): FileState;
  /** Calls `listener` on every change of state; returns an unsubscribe function. */
  subscribe(listener: (state: FileState) => void): () => void;
  close(): void;
}

export const DEFAULT_DEBOUNCE_MS = 100;

/** Identity of one version of the file: a rename-over changes `ino`, an edit `size`/`mtime`. */
function fingerprint(path: string): string {
  const s = statSync(path, { bigint: true });
  return `${s.ino}:${s.size}:${s.mtimeNs}`;
}

export const DEFAULT_POLL_MS = 1000;

/** Directory watcher; injectable so tests can simulate a watcher that drops every event. */
export type WatchDir = (dir: string, onEvent: (filename: string | null) => void) => FSWatcher;

const fsWatchDir: WatchDir = (dir, onEvent) =>
  watch(dir, (_event, filename) => onEvent(filename === null ? null : String(filename)));

/**
 * Watches one file through its parent directory, filtered by basename. Watching the directory
 * rather than the file survives atomic temp+rename writes (which replace the inode) and
 * delete/recreate. Bursts of events collapse into at most one check per `debounceMs`; a check
 * that finds the same inode, size and mtime, or identical text, emits nothing.
 */
export function watchFile(
  path: string,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  pollMs = DEFAULT_POLL_MS,
  watchDir: WatchDir = fsWatchDir,
): LiveFile {
  const name = basename(path);
  const listeners = new Set<(state: FileState) => void>();
  let state: FileState = { kind: 'missing' };
  let lastFingerprint: string | undefined;
  let timer: NodeJS.Timeout | undefined;
  let closed = false;

  const emit = (next: FileState) => {
    state = next;
    for (const l of listeners) l(next);
  };

  /** Re-reads the file; returns the new state, or undefined when nothing changed. */
  const read = (): FileState | undefined => {
    try {
      const fp = fingerprint(path);
      if (fp === lastFingerprint) return undefined;
      const text = readFileSync(path, 'utf8');
      lastFingerprint = fp;
      if (state.kind === 'content' && state.text === text) return undefined;
      return { kind: 'content', text };
    } catch {
      // ENOENT (deleted or renamed away), or a directory/permission problem: treat as gone.
      lastFingerprint = undefined;
      return state.kind === 'missing' ? undefined : { kind: 'missing' };
    }
  };

  state = read() ?? state;

  const check = () => {
    timer = undefined;
    if (closed) return;
    const next = read();
    if (next) emit(next);
  };

  // Leading-edge timer that is not reset by later events: latency stays bounded at
  // `debounceMs` even under a continuous stream of writes.
  const schedule = () => {
    if (timer === undefined && !closed) timer = setTimeout(check, debounceMs);
  };

  let watcher: FSWatcher | undefined;
  try {
    watcher = watchDir(dirname(path), (filename) => {
      // Some platforms omit the filename; then any event in the directory triggers a check.
      if (filename === null || filename === name) schedule();
    });
    watcher.on('error', () => {
      // The directory itself went away; the last state stays on screen.
    });
  } catch {
    // Unwatchable directory: serve the initial contents without live updates.
  }

  // Safety net: fs.watch can drop events (e.g. macOS FSEvents misses writes made while its
  // stream is still starting, which is longer on a loaded machine). A cheap periodic stat
  // guarantees every change surfaces within `pollMs`; unchanged fingerprints emit nothing.
  const poll = setInterval(schedule, pollMs);
  poll.unref();

  return {
    current: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      closed = true;
      clearInterval(poll);
      if (timer) clearTimeout(timer);
      watcher?.close();
      listeners.clear();
    },
  };
}

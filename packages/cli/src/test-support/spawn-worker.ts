import { type ChildProcess, spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** file:// URL of a module in `src/`, importable by a plain Node subprocess (type stripping). */
export function srcModuleUrl(name: string): string {
  return pathToFileURL(resolve(import.meta.dirname, '..', name)).href;
}

export interface WorkerResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

export interface Worker {
  child: ChildProcess;
  /** Resolves with the first stdout chunk containing `marker`. */
  waitFor(marker: string): Promise<void>;
  done: Promise<WorkerResult>;
}

/** Spawn `node` running an ES module `script` (inline source) with `args` as `process.argv[1..]`. */
export function spawnWorker(script: string, args: string[]): Worker {
  const flags = process.features.typescript ? [] : ['--experimental-strip-types'];
  const child = spawn(
    process.execPath,
    [
      ...flags,
      '--disable-warning=ExperimentalWarning',
      '--input-type=module',
      '-e',
      script,
      ...args,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stdout = '';
  let stderr = '';
  const waiters: { marker: string; resolve: () => void }[] = [];
  child.stdout?.on('data', (chunk) => {
    stdout += chunk;
    for (const waiter of [...waiters]) {
      if (stdout.includes(waiter.marker)) {
        waiters.splice(waiters.indexOf(waiter), 1);
        waiter.resolve();
      }
    }
  });
  child.stderr?.on('data', (chunk) => {
    stderr += chunk;
  });
  const done = new Promise<WorkerResult>((resolveDone, reject) => {
    child.on('error', reject);
    child.on('close', (code, signal) => resolveDone({ code, signal, stdout, stderr }));
  });
  return {
    child,
    done,
    waitFor(marker) {
      if (stdout.includes(marker)) return Promise.resolve();
      return new Promise<void>((resolveWait, reject) => {
        waiters.push({ marker, resolve: resolveWait });
        done.then(
          (result) =>
            reject(new Error(`worker exited before "${marker}": ${JSON.stringify(result)}`)),
          reject,
        );
      });
    },
  };
}

import type { ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as base, createBdd } from 'playwright-bdd';

interface BoardWorld {
  /** Source text of the board fixture chosen by the Given step. */
  source: string;
  /** Fixed clock value passed to the component, when a scenario sets one. */
  now?: string;
  /** Attributes set on the element before it is mounted. */
  attrs?: Record<string, string>;
}

/** State of one spawned `boardy view` process for the live-preview scenarios. */
export interface Preview {
  dir: string;
  child?: ChildProcess;
  stdout: string;
  stderr: string;
  exitCode?: number | null;
  blocker?: Server;
  url?: string;
  status?: number;
  /** Absolute path of the watched board file. */
  file?: string;
  /** `performance.now()` right after the scenario changed the file. */
  changedAt?: number;
  /** `performance.now()` when the scenario signalled the process. */
  signalledAt?: number;
  /** Page `load` events seen since the browser opened the preview. */
  loads?: number;
}

export const test = base.extend<{ board: BoardWorld; preview: Preview }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructuring pattern
  board: async ({}, use) => {
    await use({ source: '' });
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructuring pattern
  preview: async ({}, use) => {
    const p: Preview = { dir: mkdtempSync(join(tmpdir(), 'boardy-view-')), stdout: '', stderr: '' };
    await use(p);
    p.child?.kill('SIGKILL');
    p.blocker?.close();
    rmSync(p.dir, { recursive: true, force: true });
  },
  page: async ({ page }, use) => {
    // Fake clock helper: tests that need time control call page.clock.* after this.
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await use(page);
  },
});

export const { Given, When, Then } = createBdd(test);

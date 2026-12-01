import { spawn } from 'node:child_process';
import {
  closeSync,
  copyFileSync,
  fsyncSync,
  openSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { basename, dirname, join, resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { Given, type Preview, Then, When } from './fixtures.ts';

const cliPath = resolve(import.meta.dirname, '../../cli/dist/boardy.js');
const fixture = resolve(import.meta.dirname, '../../core/corpus/minimal.board.md');

const split = (line: string) =>
  line
    .trim()
    .replace(/^boardy\s+/, '')
    .split(/\s+/);

Given('a valid board file {string}', async ({ preview }, name: string) => {
  copyFileSync(fixture, join(preview.dir, name));
});

Given('board files {string} and {string}', async ({ preview }, a: string, b: string) => {
  for (const n of [a, b]) copyFileSync(fixture, join(preview.dir, n));
});

Given('port {int} is already bound', async ({ preview }, port: number) => {
  const blocker = createServer();
  await new Promise<void>((ok, fail) => {
    blocker.once('error', (err: NodeJS.ErrnoException) => {
      // Already bound by another process (e.g. a developer's own `boardy view`): the
      // precondition holds, so proceed without owning the port.
      if (err.code === 'EADDRINUSE') ok();
      else fail(err);
    });
    blocker.listen(port, '127.0.0.1', () => {
      preview.blocker = blocker;
      ok();
    });
  });
});

/** Spawns the built CLI; resolves once it prints a URL or exits. */
async function run(p: Preview, args: string[]): Promise<void> {
  const child = spawn(process.execPath, [cliPath, ...args], {
    cwd: p.dir,
    env: { ...process.env, NO_COLOR: '1' },
  });
  p.child = child;
  await new Promise<void>((done) => {
    const check = () => {
      const m = /http:\/\/127\.0\.0\.1:\d+\//.exec(p.stdout);
      if (m) {
        p.url = m[0];
        done();
      }
    };
    child.stdout.on('data', (d) => {
      p.stdout += d;
      check();
    });
    child.stderr.on('data', (d) => {
      p.stderr += d;
    });
    child.on('close', (code) => {
      p.exitCode = code;
      done();
    });
  });
}

When('{string} runs without {string}', async ({ preview }, line: string, flag: string) => {
  expect(line).not.toContain(flag);
  await run(preview, split(line));
});

When('{string} runs', async ({ preview }, line: string) => {
  await run(preview, split(line));
});

Given('a running preview server', async ({ preview }) => {
  await run(preview, ['view', 'plan.board.md', '--no-open']);
  expect(preview.url, preview.stderr).toBeTruthy();
});

When('a client requests {string}', async ({ preview }, path: string) => {
  const u = new URL(preview.url as string);
  // Raw request: URL normalisation by fetch would collapse the traversal segments.
  preview.status = await new Promise<number>((ok, fail) => {
    const req = request({ host: u.hostname, port: u.port, path, method: 'GET' }, (res) => {
      res.resume();
      ok(res.statusCode ?? 0);
    });
    req.on('error', fail);
    req.end();
  });
});

Then('it prints a loopback URL {string}', async ({ preview }, _shape: string) => {
  expect(preview.url, preview.stderr).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
});

Then('the page renders the board', async ({ page, preview }) => {
  await page.goto(preview.url as string);
  await expect(page.locator('boardy-board')).toBeVisible();
  await expect(page.locator('boardy-board')).not.toContainText('Empty board');
});

Then('the command exits with code {int}', async ({ preview }, code: number) => {
  await expect.poll(() => preview.exitCode).toBe(code);
});

Then('the output lists {string} and {string}', async ({ preview }, a: string, b: string) => {
  const out = preview.stdout + preview.stderr;
  expect(out).toContain(a);
  expect(out).toContain(b);
});

Then('the output says {string}', async ({ preview }, text: string) => {
  expect(preview.stdout + preview.stderr).toContain(text);
});

Then('it prints a loopback URL on a port other than {int}', async ({ preview }, port: number) => {
  expect(preview.url, preview.stderr).toBeTruthy();
  expect(new URL(preview.url as string).port).not.toBe(String(port));
});

Then('the response status is {int}', async ({ preview }, status: number) => {
  expect(preview.status).toBe(status);
});

// --- Live updates (task 5.2) ---

const liveBoard = (status: string) =>
  [
    '---',
    'boardy: 1',
    'title: Live',
    'columns:',
    '  - { id: ready, kind: ready }',
    '  - { id: doing, kind: active }',
    '  - { id: done, kind: done }',
    '---',
    '',
    '### T-001 Live task',
    `status: ${status}`,
    '',
  ].join('\n');

/** The same temp-file + fsync + rename sequence the CLI's atomicWriteFile uses. */
function writeAtomically(path: string, text: string): void {
  const temp = join(dirname(path), `.${basename(path)}.${process.pid}.${Date.now()}.tmp`);
  const fd = openSync(temp, 'wx');
  try {
    writeSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temp, path);
}

/** Card selector that pierces every shadow root, evaluated in the page. */
const cardIn = (column: string, id: string) =>
  `[data-column-id="${column}"] [data-task-id="${id}"]`;

/** Polls the page every 16ms (Playwright's own timers, unaffected by the fake clock). */
async function waitForCard(page: Page, column: string, id: string, timeout: number) {
  await page.waitForFunction(
    (sel) => {
      const find = (root: Document | ShadowRoot): Element | null => {
        const hit = root.querySelector(sel);
        if (hit) return hit;
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot) {
            const inner = find(el.shadowRoot);
            if (inner) return inner;
          }
        }
        return null;
      };
      return find(document) !== null;
    },
    cardIn(column, id),
    { polling: 16, timeout },
  );
}

Given(
  'a board file {string} with T-001 in {string}',
  async ({ preview }, name: string, status: string) => {
    writeFileSync(join(preview.dir, name), liveBoard(status));
  },
);

Given('a browser showing {string}', async ({ page, preview }, name: string) => {
  preview.file = join(preview.dir, name);
  // An ephemeral port: view.feature's "Port in use" owns 4387 while running in another worker.
  await run(preview, ['view', name, '--no-open', '--port', '0']);
  expect(preview.url, preview.stderr).toBeTruthy();
  preview.loads = 0;
  page.on('load', () => {
    preview.loads = (preview.loads ?? 0) + 1;
  });
  await page.goto(preview.url as string);
  await expect(page.locator('boardy-board [data-task-id="T-001"]')).toBeVisible();
  // Let the event stream connect before the file changes.
  await expect(page.locator('body')).toHaveAttribute('data-live', 'connected');
});

When('the file is rewritten atomically with T-001 in {string}', async ({ preview }, s: string) => {
  writeAtomically(preview.file as string, liveBoard(s));
  preview.changedAt = performance.now();
});

When('the file is deleted', async ({ preview }) => {
  unlinkSync(preview.file as string);
});

When('the file is recreated with T-001 in {string}', async ({ preview }, s: string) => {
  writeFileSync(preview.file as string, liveBoard(s));
  preview.changedAt = performance.now();
});

Then(
  'within {int}ms the page shows T-001 in the {string} column',
  async ({ page, preview }, ms: number, column: string) => {
    const left = ms - (performance.now() - (preview.changedAt as number));
    await waitForCard(page, column, 'T-001', Math.max(1, left));
    expect(performance.now() - (preview.changedAt as number)).toBeLessThanOrEqual(ms);
  },
);

Then('the page still shows T-001 in the {string} column', async ({ page }, column: string) => {
  await expect(page.locator(`boardy-board ${cardIn(column, 'T-001')}`)).toBeVisible();
});

Then('the page shows the {string} notice', async ({ page }, text: string) => {
  await expect(page.locator('#boardy-notice')).toBeVisible();
  await expect(page.locator('#boardy-notice')).toContainText(text);
});

Then('the {string} notice is gone', async ({ page }, text: string) => {
  await expect(page.getByRole('status').filter({ hasText: text })).toBeHidden();
});

Then('the page was not reloaded', async ({ preview }) => {
  expect(preview.loads).toBe(1);
});

// --- Reveal and shutdown (task 5.3) ---

/** A board whose T-003 heading sits on line 22 (T-001 and T-002 carry filler notes). */
function revealBoard(): string {
  const lines = [
    '---',
    'boardy: 1',
    'title: Reveal',
    'columns:',
    '  - { id: ready, kind: ready }',
    '  - { id: doing, kind: active }',
    '  - { id: done, kind: done }',
    '---',
    '',
  ];
  for (const id of ['T-001', 'T-002']) {
    lines.push(`### ${id} Task ${id}`, 'status: ready', '', 'Some notes.', 'More notes.', '');
  }
  lines.push('### T-003 Third task', 'status: ready', '');
  return lines.join('\n');
}

Given(
  'a board file {string} whose task T-003 heading is on line {int}',
  async ({ preview }, name: string, line: number) => {
    const text = revealBoard();
    expect(text.split('\n').findIndex((l) => l.startsWith('### T-003')) + 1).toBe(line);
    writeFileSync(join(preview.dir, name), text);
  },
);

Given('a running {string} on an ephemeral port', async ({ preview }, _cmd: string) => {
  await run(preview, ['view', 'plan.board.md', '--no-open', '--port', '0']);
  expect(preview.url, preview.stderr).toBeTruthy();
});

When('the user activates the reveal action of T-003 in the preview page', async ({ page }) => {
  await page.locator('boardy-board [data-task-id="T-003"] [data-reveal]').click({ force: true });
});

Then('stdout prints {string}', async ({ preview }, text: string) => {
  await expect.poll(() => preview.stdout.split('\n')).toContain(text);
});

When('the preview receives SIGINT', async ({ preview }) => {
  preview.signalledAt = performance.now();
  preview.child?.kill('SIGINT');
});

Then(
  'it exits with code {int} within {int} seconds',
  async ({ preview }, code: number, s: number) => {
    await expect.poll(() => preview.exitCode, { timeout: s * 1000 }).toBe(code);
    expect(performance.now() - (preview.signalledAt as number)).toBeLessThanOrEqual(s * 1000);
  },
);

Then('no stack trace is printed', async ({ preview }) => {
  expect(preview.stderr).not.toMatch(/^\s+at .+|\w*Error\b/m);
});

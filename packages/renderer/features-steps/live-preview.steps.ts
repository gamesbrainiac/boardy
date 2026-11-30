import { spawn } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { expect } from '@playwright/test';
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
  preview.blocker = createServer();
  await new Promise<void>((ok, fail) => {
    preview.blocker?.once('error', fail);
    preview.blocker?.listen(port, '127.0.0.1', ok);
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

Then('it prints a loopback URL', async ({ preview }) => {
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

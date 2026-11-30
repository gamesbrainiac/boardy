import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const sizeCli = resolve(repoRoot, 'tools/size-check/src/cli.ts');

// Scenario state. Playwright runs one scenario's steps sequentially in one worker,
// and the Given step resets everything, so module-level state is safe here.
let fixturePath: string | undefined;
let sizeResult: { status: number | null; stdout: string; stderr: string } | undefined;

Given(
  'an oversized bundle fixture of {int} KB',
  // biome-ignore lint/correctness/noEmptyPattern: playwright-bdd requires a destructuring pattern
  ({}, kb: number) => {
    // Random bytes do not compress, so the gzipped size is about the raw size.
    const dir = mkdtempSync(join(tmpdir(), 'boardy-size-'));
    fixturePath = join(dir, 'oversized.iife.js');
    writeFileSync(fixturePath, randomBytes(kb * 1024));
  },
);

When('the size check runs', () => {
  expect(fixturePath, 'the Given step must create the fixture').toBeDefined();
  const res = spawnSync(
    process.execPath,
    ['--import', 'tsx', sizeCli, '--file', fixturePath as string, '--budget', '90'],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  sizeResult = { status: res.status, stdout: res.stdout, stderr: res.stderr };
});

Then(
  'it exits with code {int}',
  // biome-ignore lint/correctness/noEmptyPattern: playwright-bdd requires a destructuring pattern
  ({}, code: number) => {
    expect(sizeResult?.status, sizeResult?.stderr).toBe(code);
  },
);

Then(
  'the output reports the size {string}',
  // biome-ignore lint/correctness/noEmptyPattern: playwright-bdd requires a destructuring pattern
  ({}, size: string) => {
    expect(`${sizeResult?.stdout}${sizeResult?.stderr}`).toContain(size);
  },
);

Then(
  'the output names the budget {string}',
  // biome-ignore lint/correctness/noEmptyPattern: playwright-bdd requires a destructuring pattern
  ({}, budget: string) => {
    expect(`${sizeResult?.stdout}${sizeResult?.stderr}`).toContain(budget);
  },
);

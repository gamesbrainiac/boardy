import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cli = resolve(repoRoot, 'tools/verify/src/ci-local.ts');
const names = ['install', 'verify'];

let stepsJson = '';

Given(
  'a local CI step list whose {string} step fails',
  function (this: BoardyWorld, failing: string) {
    stepsJson = JSON.stringify(
      names.map((name) => ({
        name,
        command: process.execPath,
        args: ['-e', `process.exit(${name === failing ? 1 : 0})`],
      })),
    );
  },
);

When('a contributor runs "pnpm ci:local"', async function (this: BoardyWorld) {
  await this.runCommand(process.execPath, ['--import', 'tsx', cli], repoRoot, {
    ...process.env,
    BOARDY_CI_LOCAL_STEPS: stepsJson,
  });
});

Then('the local CI runner exits non-zero', function (this: BoardyWorld) {
  assert.notEqual(this.result?.exitCode, 0, this.result?.stderr);
});

Then(
  'the local CI output names the failing step {string}',
  function (this: BoardyWorld, step: string) {
    const out = `${this.result?.stdout}${this.result?.stderr}`;
    assert.ok(out.includes(`failed at step: ${step}`), out);
  },
);

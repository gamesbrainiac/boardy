import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cli = resolve(repoRoot, 'tools/verify/src/cli.ts');
const names = ['lint', 'typecheck', 'test'];

let stepsJson = '';

function fakeSteps(failing?: string): string {
  return JSON.stringify(
    names.map((name) => ({
      name,
      command: process.execPath,
      args: ['-e', `process.exit(${name === failing ? 1 : 0})`],
    })),
  );
}

Given('a verify run whose steps all pass', function (this: BoardyWorld) {
  stepsJson = fakeSteps();
});

Given('a verify run whose {string} step fails', function (this: BoardyWorld, step: string) {
  stepsJson = fakeSteps(step);
});

When('a contributor runs "pnpm verify"', async function (this: BoardyWorld) {
  const env = process.env;
  const prev = env.BOARDY_VERIFY_STEPS;
  env.BOARDY_VERIFY_STEPS = stepsJson;
  try {
    await this.runCommand(process.execPath, ['--import', 'tsx', cli], repoRoot);
  } finally {
    if (prev === undefined) delete env.BOARDY_VERIFY_STEPS;
    else env.BOARDY_VERIFY_STEPS = prev;
  }
});

Then('verify exits with code 0', function (this: BoardyWorld) {
  assert.equal(this.result?.exitCode, 0, this.result?.stderr);
});

Then('verify exits non-zero', function (this: BoardyWorld) {
  assert.notEqual(this.result?.exitCode, 0);
});

Then(
  'the verify output names the failing step {string}',
  function (this: BoardyWorld, step: string) {
    assert.ok(this.result?.stderr.includes(step), this.result?.stderr);
  },
);

Given(
  'a fixture package {string} with {int}% line coverage',
  async function (this: BoardyWorld, pkgPath: string, percent: number) {
    const pkg = pkgPath.replace(/^packages\//, '');
    await this.writeFile(`packages/${pkg}/src/index.ts`, 'export const x = 1;\n');
    const da = Array.from({ length: 100 }, (_, i) => `DA:${i + 1},${i < percent ? 1 : 0}`);
    await this.writeFile(
      `packages/${pkg}/coverage/lcov.info`,
      `SF:src/index.ts\n${da.join('\n')}\nend_of_record\n`,
    );
  },
);

When(
  'a contributor runs "pnpm verify" restricted to its coverage step',
  async function (this: BoardyWorld) {
    const root = await this.createTmpDir();
    const coverageCli = resolve(repoRoot, 'tools/verify/src/coverage.ts');
    const steps = JSON.stringify([
      {
        name: 'coverage',
        command: process.execPath,
        args: ['--import', 'tsx', coverageCli, '--root', root],
      },
    ]);
    const prev = process.env.BOARDY_VERIFY_STEPS;
    process.env.BOARDY_VERIFY_STEPS = steps;
    try {
      await this.runCommand(process.execPath, ['--import', 'tsx', cli], repoRoot);
    } finally {
      if (prev === undefined) delete process.env.BOARDY_VERIFY_STEPS;
      else process.env.BOARDY_VERIFY_STEPS = prev;
    }
  },
);

Then(
  'the verify output names the package {string} and the metric {string}',
  function (this: BoardyWorld, pkgPath: string, metric: string) {
    const pkg = pkgPath.replace(/^packages\//, '');
    const out = `${this.result?.stdout}${this.result?.stderr}`;
    assert.ok(out.includes(`packages/${pkg}`) && out.includes(metric), out);
  },
);

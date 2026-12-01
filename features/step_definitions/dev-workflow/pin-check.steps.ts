import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cli = resolve(repoRoot, 'tools/pin-check/src/cli.ts');

Given('a workflow file using {string}', async function (this: BoardyWorld, action: string) {
  await this.writeFile(
    '.github/workflows/ci.yml',
    `name: ci\non: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ${action}\n`,
  );
});

Given(
  'a package.json dependency declared as {string}',
  async function (this: BoardyWorld, range: string) {
    await this.writeFile(
      'package.json',
      `${JSON.stringify({ name: 'fixture', private: true, dependencies: { 'left-pad': range } })}\n`,
    );
  },
);

async function runPinCheck(world: BoardyWorld): Promise<void> {
  const dir = await world.createTmpDir();
  await world.runCommand(
    process.execPath,
    ['--import', 'tsx', cli, '--skip-audit', '--root', dir],
    repoRoot,
  );
}

When('the pin check runs', async function (this: BoardyWorld) {
  await runPinCheck(this);
});

When(
  'a contributor runs "pnpm verify" restricted to its pin check',
  async function (this: BoardyWorld) {
    await runPinCheck(this);
  },
);

Then('it fails', function (this: BoardyWorld) {
  assert.equal(this.result?.exitCode, 1, this.result?.stdout);
});

Then('the output names {string}', function (this: BoardyWorld, text: string) {
  assert.ok(this.result?.stderr.includes(text), this.result?.stderr);
});

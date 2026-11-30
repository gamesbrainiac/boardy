import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const UNDEFINED_STEP = 'a step that nobody defined';
const cucumberBin = fileURLToPath(
  new URL('../../../node_modules/@cucumber/cucumber/bin/cucumber.js', import.meta.url),
);

Given(
  'a feature file containing a step with no step definition',
  async function (this: BoardyWorld) {
    await this.writeFile(
      'fixture/undefined.feature',
      `Feature: Fixture\n\n  Scenario: Has undefined step\n    Given ${UNDEFINED_STEP}\n`,
    );
  },
);

When('the acceptance tests run', async function (this: BoardyWorld) {
  const dir = await this.createTmpDir();
  await this.runCommand(
    process.execPath,
    [cucumberBin, '--strict', 'fixture/undefined.feature'],
    dir,
  );
});

Then('the run exits non-zero and names the undefined step', function (this: BoardyWorld) {
  assert.ok(this.result, 'no command result captured');
  assert.notEqual(this.result.exitCode, 0);
  assert.match(this.result.stdout + this.result.stderr, new RegExp(UNDEFINED_STEP));
});

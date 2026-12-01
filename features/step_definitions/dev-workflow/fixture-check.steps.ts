import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cli = resolve(repoRoot, 'tools/fixture-check/src/cli.ts');

const FRONTMATTER = '---\nboardy: 1\ncolumns:\n  - id: todo\n    kind: backlog\n---\n\n';

Given(
  'a fixture {string} whose tasks use {string} instead of {string}',
  async function (this: BoardyWorld, path: string, wrong: string, _right: string) {
    await this.writeFile(path, `${FRONTMATTER}### T-001 Task\n${wrong}\n`);
  },
);

Given(
  'a fixture named {string} with a {string} error',
  async function (this: BoardyWorld, path: string, _code: string) {
    // BD021: a task status that names no column.
    await this.writeFile(
      `packages/vscode/test-fixtures/${path}`,
      `${FRONTMATTER}### T-001 Task\nstatus: blocked\n`,
    );
  },
);

When('the fixture check runs', async function (this: BoardyWorld) {
  const dir = await this.createTmpDir();
  await this.runCommand(process.execPath, ['--import', 'tsx', cli, '--root', dir], repoRoot);
});

Then(
  'it exits non-zero and reports {string} for {string}',
  function (this: BoardyWorld, code: string, file: string) {
    assert.notEqual(this.result?.exitCode, 0);
    const err = this.result?.stderr ?? '';
    assert.ok(err.includes(code) && err.includes(file), err);
  },
);

Then('it exits 0', function (this: BoardyWorld) {
  assert.equal(this.result?.exitCode, 0, this.result?.stderr);
});

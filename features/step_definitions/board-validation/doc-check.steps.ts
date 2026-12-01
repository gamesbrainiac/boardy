import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { DIAGNOSTICS } from '../../../packages/core/src/diagnostics.ts';
import type { BoardyWorld } from '../../support/world.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cli = resolve(repoRoot, 'tools/doc-check/src/cli.ts');

Given(
  /^a docs\/diagnostics\.md fixture missing the "([^"]*)" section$/,
  async function (this: BoardyWorld, code: string) {
    const sections = Object.values(DIAGNOSTICS)
      .filter((d) => d.code !== code)
      .map((d) => `## ${d.code} ${d.name}\n\nFixture section.\n`);
    await this.writeFile('docs/diagnostics.md', `# Diagnostics\n\n${sections.join('\n')}`);
  },
);

When('doc-check runs against the fixture doc', async function (this: BoardyWorld) {
  const dir = await this.createTmpDir();
  await this.runCommand(
    process.execPath,
    ['--import', 'tsx', cli, '--doc', join(dir, 'docs/diagnostics.md')],
    repoRoot,
  );
});

When(/^doc-check runs against the real docs\/diagnostics\.md$/, async function (this: BoardyWorld) {
  await this.runCommand(
    process.execPath,
    ['--import', 'tsx', cli, '--doc', resolve(repoRoot, 'docs/diagnostics.md')],
    repoRoot,
  );
});

Then('doc-check exits with code 0', function (this: BoardyWorld) {
  assert.equal(this.result?.exitCode, 0, this.result?.stderr);
});

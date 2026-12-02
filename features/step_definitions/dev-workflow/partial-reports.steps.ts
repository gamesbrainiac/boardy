import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const tsxLoader = import.meta.resolve('tsx');
const traceCli = join(repo, 'tools/trace/src/cli.ts');
const gherkinCli = join(repo, 'tools/verify/src/gherkin.ts');

const sha = async (path: string): Promise<string> =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex');

const cucumberJson = (status: string): string =>
  JSON.stringify([
    {
      name: 'Fixture feature',
      tags: [{ name: '@board-format' }],
      elements: [
        {
          type: 'scenario',
          name: 'Parse a minimal board',
          steps: [{ result: { status } }],
        },
      ],
    },
  ]);

let fullSha = '';

Given(
  'a full {string} run has written {string}',
  async function (this: BoardyWorld, _cmd: string, report: string) {
    const root = await this.createTmpDir();
    // A fixture repo that runs the real cucumber.mjs and gherkin.ts wrapper against one tiny feature.
    await symlink(join(repo, 'node_modules'), join(root, 'node_modules'));
    await this.writeFile('cucumber.mjs', await readFile(join(repo, 'cucumber.mjs'), 'utf8'));
    await this.writeFile(
      'features/board-format/fixture.feature',
      '@board-format\nFeature: Fixture feature\n\n  Scenario: Parse a minimal board\n    Given a step\n',
    );
    await this.writeFile(
      'features/step_definitions/fixture.steps.ts',
      "import { Given } from '@cucumber/cucumber';\nGiven('a step', () => {});\n",
    );
    // Clear BOARDY_PARTIAL_REPORT: when this suite itself runs filtered, the fixture's full run
    // must still write the full report.
    const res = await this.runCommand(process.execPath, ['--import', tsxLoader, gherkinCli], root, {
      ...process.env,
      NODE_V8_COVERAGE: undefined,
      BOARDY_PARTIAL_REPORT: undefined,
    });
    assert.equal(res.exitCode, 0, res.stdout + res.stderr);
    fullSha = await sha(join(root, report));
  },
);

When('{string} runs', async function (this: BoardyWorld, line: string) {
  if (line.startsWith('pnpm trace')) {
    const args = line.replace(/^pnpm trace\s*/, '').split(' ');
    await this.runCommand(process.execPath, ['--import', tsxLoader, traceCli, ...args]);
    return;
  }
  const args = line.replace(/^pnpm gherkin\s*/, '').split(' ');
  await this.runCommand(
    process.execPath,
    ['--import', tsxLoader, gherkinCli, ...args],
    this.tmpDir,
    { ...process.env, NODE_V8_COVERAGE: undefined, BOARDY_PARTIAL_REPORT: undefined },
  );
  assert.equal(this.result?.exitCode, 0, (this.result?.stdout ?? '') + (this.result?.stderr ?? ''));
});

Then(
  "{string} is unchanged and the run's results are written to {string}",
  async function (this: BoardyWorld, full: string, partial: string) {
    const root = this.tmpDir ?? '';
    assert.equal(await sha(join(root, full)), fullSha, 'full report changed');
    const parsed = JSON.parse(await readFile(join(root, partial), 'utf8')) as unknown[];
    assert.ok(parsed.length > 0, 'partial report is empty');
  },
);

Given(
  'a full report where every traced scenario passed, and a partial report in {string} listing one of them as failed',
  async function (this: BoardyWorld, partialDir: string) {
    await this.writeFile(
      'openspec/specs/board-format/spec.md',
      '# board-format\n\n## Purpose\n\nA purpose long enough to pass validation.\n\n## Requirements\n\n### Requirement: Main requirement\nThe system SHALL work.\n\n#### Scenario: Parse a minimal board\n- **WHEN** it runs\n- **THEN** it works\n',
    );
    await this.writeFile(
      'features/board-format/parse.feature',
      '@board-format\nFeature: Fixture feature\n\n  Scenario: Parse a minimal board\n    Given a step\n',
    );
    await this.writeFile('reports/bdd/cucumber-js.json', cucumberJson('passed'));
    await this.writeFile(join(partialDir, 'cucumber-js.json'), cucumberJson('failed'));
  },
);

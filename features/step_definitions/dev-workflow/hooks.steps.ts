import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { After, Given, Then, When } from '@cucumber/cucumber';

const repoRoot = resolve(import.meta.dirname, '../../..');

interface HookFixture {
  dir?: string;
  output: string;
  status: number | null;
}

const fixtures = new WeakMap<object, HookFixture>();

function fixtureOf(world: object): HookFixture {
  let fixture = fixtures.get(world);
  if (!fixture) {
    fixture = { output: '', status: null };
    fixtures.set(world, fixture);
  }
  return fixture;
}

function dirOf(world: object): string {
  const { dir } = fixtureOf(world);
  assert.ok(dir, 'fixture repository not created');
  return dir;
}

function env(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: `${join(repoRoot, 'node_modules/.bin')}:${process.env.PATH ?? ''}`,
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
}

function run(cwd: string, cmd: string, args: string[]) {
  return spawnSync(cmd, args, { cwd, env: env(), encoding: 'utf8' });
}

Given('a git repository with the Boardy hooks installed', function () {
  const dir = mkdtempSync(join(tmpdir(), 'boardy-hooks-'));
  fixtureOf(this).dir = dir;
  for (const file of ['lefthook.yml', 'commitlint.config.js', 'biome.json']) {
    copyFileSync(join(repoRoot, file), join(dir, file));
  }
  symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify({ name: 'fixture', private: true, scripts: { typecheck: 'true' } })}\n`,
  );
  // biome's vcs integration needs a gitignore-aware but isolated project
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  mkdirSync(join(dir, 'src'));
  for (const args of [
    ['init', '-q'],
    ['config', 'commit.gpgsign', 'false'],
  ]) {
    const result = run(dir, 'git', args);
    assert.equal(result.status, 0, result.stderr);
  }
  const install = run(dir, 'lefthook', ['install']);
  assert.equal(install.status, 0, install.stdout + install.stderr);
});

Given('a staged file with valid content', function () {
  const dir = dirOf(this);
  writeFileSync(join(dir, 'src/ok.ts'), 'export const ok = 1;\n');
  assert.equal(run(dir, 'git', ['add', 'src/ok.ts']).status, 0);
});

Given('a staged file with a lint error', function () {
  const dir = dirOf(this);
  writeFileSync(join(dir, 'src/bad.ts'), 'debugger;\nvar x = 1 == 1;\nexport { x };\n');
  assert.equal(run(dir, 'git', ['add', 'src/bad.ts']).status, 0);
});

When('I commit with the message {string}', function (message: string) {
  const fixture = fixtureOf(this);
  const result = run(dirOf(this), 'git', ['commit', '-m', message]);
  fixture.status = result.status;
  fixture.output = `${result.stdout}${result.stderr}`;
});

Then('the commit is rejected', function () {
  const { status, output } = fixtureOf(this);
  assert.notEqual(status, 0, `commit unexpectedly succeeded:\n${output}`);
});

Then('the output explains the commit message problem', function () {
  const { output } = fixtureOf(this);
  assert.match(output, /subject may not be empty|type may not be empty/);
});

Then('the output reports the lint error', function () {
  const { output } = fixtureOf(this);
  assert.match(output, /lint\/|biome/i);
});

After(function () {
  const { dir } = fixtureOf(this);
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
  }
});

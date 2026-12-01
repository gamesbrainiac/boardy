import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parse } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

export const cliPath = resolve(import.meta.dirname, '../../../packages/cli/dist/boardy.js');

/** Split a command line into args, honouring single and double quotes (no shell). */
export function splitArgs(line: string): string[] {
  const args: string[] = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null = re.exec(line);
  while (m !== null) {
    args.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : (m[2] ?? m[3] ?? ''));
    m = re.exec(line);
  }
  return args;
}

/** Arguments of a `boardy …` command line, without the leading `boardy`. */
export function boardyArgs(line: string): string[] {
  return splitArgs(line.trim().replace(/^boardy(\s+|$)/, ''));
}

/** The environment a CLI run sees: no inherited BOARDY_* variables, plus the scenario's own. */
export function cliEnvironment(world: BoardyWorld): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('BOARDY_')) delete env[key];
  }
  env.NO_COLOR = '1';
  if (world.cliNow !== undefined) env.BOARDY_NOW = world.cliNow;
  Object.assign(env, world.cliEnv);
  for (const key of world.cliUnsetEnv) delete env[key];
  return env;
}

async function runCli(world: BoardyWorld, line: string): Promise<void> {
  const cwd = world.cliCwd ?? (await world.createTmpDir());
  await world.runCommand(
    process.execPath,
    [cliPath, ...boardyArgs(line)],
    cwd,
    cliEnvironment(world),
  );
}

function result(world: BoardyWorld) {
  assert.ok(world.result, 'no command has been run: add a "When I run" step first');
  return world.result;
}

async function readTmp(world: BoardyWorld, name: string): Promise<string> {
  return readFile(join(await world.createTmpDir(), name), 'utf8');
}

/** Walk a dotted/bracketed JSON path like `data.tasks[0].id`. */
function jsonAt(doc: unknown, path: string): unknown {
  let cur: unknown = doc;
  for (const part of path.split(/[.[\]]/).filter(Boolean)) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

function stdoutJson(world: BoardyWorld): unknown {
  const { stdout } = result(world);
  try {
    return JSON.parse(stdout);
  } catch {
    assert.fail(`stdout is not a single JSON document:\n${stdout}`);
  }
}

/** Value of a `key: value` field line inside the `### <id> ...` section of a board. */
function taskField(text: string, id: string, field: string): string | undefined {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`### ${id} `) || l === `### ${id}`);
  assert.notEqual(start, -1, `task ${id} not found in board file`);
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i] as string;
    if (/^#{1,3} /.test(line)) break;
    const m = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (m && m[1] === field) return m[2]?.trim();
  }
  return undefined;
}

Given('a board file {string}:', async function (this: BoardyWorld, name: string, doc: string) {
  await this.writeFile(name, doc.endsWith('\n') ? doc : `${doc}\n`);
});

Given(
  'the environment variable {word} is {string}',
  function (this: BoardyWorld, k: string, v: string) {
    this.cliEnv[k] = v;
    this.cliUnsetEnv.delete(k);
  },
);

Given('the environment variable {word} is unset', function (this: BoardyWorld, k: string) {
  delete this.cliEnv[k];
  this.cliUnsetEnv.add(k);
});

Given('the current time is {string}', function (this: BoardyWorld, iso: string) {
  this.cliNow = iso;
});

Given('the working directory is {string}', async function (this: BoardyWorld, dir: string) {
  this.cliCwd = join(await this.createTmpDir(), dir);
});

When('I run {string}', async function (this: BoardyWorld, line: string) {
  await runCli(this, line);
});

When(
  'I run {string} without {string}',
  async function (this: BoardyWorld, line: string, omitted: string) {
    assert.ok(!splitArgs(line).includes(omitted), `${omitted} must be omitted`);
    await runCli(this, line);
  },
);

Given(
  /^the environment has (BOARDY_[A-Z_]+)=(\S+)$/,
  function (this: BoardyWorld, k: string, v: string) {
    this.cliEnv[k] = v;
    this.cliUnsetEnv.delete(k);
  },
);

Then(
  /^the JSON output has (\S+): (true|false)$/,
  function (this: BoardyWorld, path: string, expected: string) {
    const actual = jsonAt(stdoutJson(this), path);
    assert.equal(String(actual), expected, `JSON ${path} was ${JSON.stringify(actual)}`);
  },
);

Then('the exit code is {int}', function (this: BoardyWorld, code: number) {
  const r = result(this);
  assert.equal(r.exitCode, code, `stdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
});

Then('stdout contains {string}', function (this: BoardyWorld, text: string) {
  assert.ok(result(this).stdout.includes(text), `stdout was:\n${result(this).stdout}`);
});

Then('stdout does not contain {string}', function (this: BoardyWorld, text: string) {
  assert.ok(!result(this).stdout.includes(text), `stdout was:\n${result(this).stdout}`);
});

Then('stderr contains {string}', function (this: BoardyWorld, text: string) {
  assert.ok(result(this).stderr.includes(text), `stderr was:\n${result(this).stderr}`);
});

Then('stderr does not contain {string}', function (this: BoardyWorld, text: string) {
  assert.ok(!result(this).stderr.includes(text), `stderr was:\n${result(this).stderr}`);
});

Then('stdout is empty', function (this: BoardyWorld) {
  assert.equal(result(this).stdout, '');
});

Then('stdout is a single JSON document', function (this: BoardyWorld) {
  stdoutJson(this);
});

Then(
  'the JSON field {string} equals {string}',
  function (this: BoardyWorld, path: string, expected: string) {
    const actual = jsonAt(stdoutJson(this), path);
    assert.equal(String(actual), expected, `JSON ${path} was ${JSON.stringify(actual)}`);
  },
);

Then('the JSON field {string} is present', function (this: BoardyWorld, path: string) {
  assert.notEqual(jsonAt(stdoutJson(this), path), undefined, `JSON ${path} is missing`);
});

Then(
  'the file {string} contains {string}',
  async function (this: BoardyWorld, name: string, text: string) {
    const content = await readTmp(this, name);
    assert.ok(content.includes(text), `${name} was:\n${content}`);
  },
);

Then(
  'the file {string} does not contain {string}',
  async function (this: BoardyWorld, name: string, text: string) {
    const content = await readTmp(this, name);
    assert.ok(!content.includes(text), `${name} was:\n${content}`);
  },
);

Then(
  'task {string} in {string} has {word} {string}',
  async function (this: BoardyWorld, id: string, name: string, field: string, value: string) {
    const actual = taskField(await readTmp(this, name), id, field);
    assert.equal(actual, value, `${id}.${field} was ${JSON.stringify(actual)}`);
  },
);

Then(
  'the JSON output validates against {string}',
  async function (this: BoardyWorld, schemaPath: string) {
    const schemaFile = resolve(import.meta.dirname, '../../..', schemaPath);
    const schema = JSON.parse(await readFile(schemaFile, 'utf8'));
    const validate = new Ajv2020({ strict: false }).compile(schema);
    const doc = stdoutJson(this);
    assert.ok(validate(doc), `${JSON.stringify(validate.errors)}\n${JSON.stringify(doc)}`);
  },
);

Then(
  'task {string} in {string} has acceptance progress {int} of {int}',
  async function (this: BoardyWorld, id: string, name: string, done: number, total: number) {
    const task = parse(await readTmp(this, name)).tasks.find((t) => t.id === id);
    assert.ok(task, `task ${id} not found`);
    assert.deepEqual(
      { done: task.acceptanceProgress.done, total: task.acceptanceProgress.total },
      { done, total },
    );
  },
);

Then(
  'task {string} in {string} has no {word}',
  async function (this: BoardyWorld, id: string, name: string, field: string) {
    const actual = taskField(await readTmp(this, name), id, field);
    assert.equal(actual, undefined, `${id}.${field} was ${JSON.stringify(actual)}`);
  },
);

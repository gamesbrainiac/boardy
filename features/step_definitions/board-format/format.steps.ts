import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { DEFAULT_COLUMNS, parse, serialize } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

const corpusDir = resolve(import.meta.dirname, '../../../packages/core/corpus');

interface CorpusEntry {
  name: string;
  bytes: Buffer;
  output?: Buffer;
}

/** Per-scenario corpus state, kept here so the shared world stays format-agnostic. */
const corpusState = new WeakMap<BoardyWorld, CorpusEntry[]>();

function requireBoard(world: BoardyWorld) {
  assert.notEqual(world.board, undefined, 'board not parsed: add a "When it is parsed" step first');
  return world.board as NonNullable<BoardyWorld['board']>;
}

function requireCorpus(world: BoardyWorld): CorpusEntry[] {
  const entries = corpusState.get(world);
  assert.ok(entries, 'no corpus loaded: add "Given every document in the conformance corpus"');
  return entries;
}

Then('the board is titled {string}', function (this: BoardyWorld, title: string) {
  assert.equal(requireBoard(this).title, title);
});

Then('the board has the default columns', function (this: BoardyWorld) {
  assert.deepEqual(requireBoard(this).columns, DEFAULT_COLUMNS);
});

Then('the board has {int} task(s)', function (this: BoardyWorld, count: number) {
  assert.equal(requireBoard(this).tasks.length, count);
});

function assertFatal(world: BoardyWorld, code: string, name: string, line?: number): void {
  const found = world.diagnostics.map((d) => `${d.code} ${d.name}@${d.line}`);
  const hit = world.diagnostics.find(
    (d) =>
      d.code === code &&
      d.name === name &&
      d.severity === 'error' &&
      (line === undefined || d.line === line),
  );
  assert.ok(hit, `expected ${code} ${name}${line ? ` at line ${line}` : ''}; got ${found}`);
}

Then(
  'parsing fails with diagnostic {word} {word} at line {int}',
  function (this: BoardyWorld, code: string, name: string, line: number) {
    assertFatal(this, code, name, line);
  },
);

Then(
  'parsing fails with diagnostic {word} {word}',
  function (this: BoardyWorld, code: string, name: string) {
    assertFatal(this, code, name);
  },
);

Given('every document in the conformance corpus', async function (this: BoardyWorld) {
  const names = (await readdir(corpusDir)).filter((f) => f.endsWith('.board.md')).sort();
  assert.ok(names.length > 0, `no *.board.md files in ${corpusDir}`);
  const entries = await Promise.all(
    names.map(async (name) => ({ name, bytes: await readFile(resolve(corpusDir, name)) })),
  );
  corpusState.set(this, entries);
});

When('each is parsed and serialized without mutation', function (this: BoardyWorld) {
  for (const entry of requireCorpus(this)) {
    entry.output = Buffer.from(serialize(parse(entry.bytes.toString('utf8'))), 'utf8');
  }
});

Then('every output equals its input byte-for-byte', function (this: BoardyWorld) {
  for (const { name, bytes, output } of requireCorpus(this)) {
    assert.ok(output, `${name} was not serialized`);
    assert.ok(bytes.equals(output), `${name} did not round-trip byte-for-byte`);
  }
});

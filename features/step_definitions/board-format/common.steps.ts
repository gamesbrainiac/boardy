import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { derive, parse, validate } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

const corpusDir = resolve(import.meta.dirname, '../../../packages/core/corpus');

Given('a board:', function (this: BoardyWorld, docString: string) {
  this.boardText = docString;
});

Given('the corpus board {string}', async function (this: BoardyWorld, name: string) {
  this.boardText = await readFile(resolve(corpusDir, `${name}.board.md`), 'utf8');
});

function requireText(world: BoardyWorld): string {
  assert.notEqual(world.boardText, undefined, 'no board text: add a Given step first');
  return world.boardText as string;
}

function requireBoard(world: BoardyWorld) {
  assert.notEqual(world.board, undefined, 'board not parsed: add a "When it is parsed" step first');
  return world.board as NonNullable<BoardyWorld['board']>;
}

When('it is parsed', function (this: BoardyWorld) {
  this.board = parse(requireText(this));
  this.diagnostics = this.board.diagnostics;
});

When('it is validated', function (this: BoardyWorld) {
  this.board ??= parse(requireText(this));
  this.diagnostics = validate(this.board, { now: new Date() });
});

When('derived states are computed at {string}', function (this: BoardyWorld, now: string) {
  this.board ??= parse(requireText(this));
  this.derived = derive(requireBoard(this), new Date(now));
});

Given(/^a file "[^"]+" containing:$/, function (this: BoardyWorld, docString: string) {
  this.boardText = docString;
});

Given(
  /^a \.board\.md file with no YAML frontmatter:$/,
  function (this: BoardyWorld, docString: string) {
    this.boardText = docString;
  },
);

Then(
  'diagnostic {word} {word} is reported at line {int}',
  function (this: BoardyWorld, code: string, name: string, line: number) {
    const hit = this.diagnostics.find((d) => d.code === code && d.name === name && d.line === line);
    assert.ok(
      hit,
      `expected ${code} ${name} at line ${line}; got ${JSON.stringify(this.diagnostics.map((d) => `${d.code} ${d.name}@${d.line}`))}`,
    );
  },
);

Then(
  'diagnostic {word} is reported at line {int}',
  function (this: BoardyWorld, code: string, line: number) {
    const hit = this.diagnostics.find((d) => d.code === code && d.line === line);
    assert.ok(
      hit,
      `expected ${code} at line ${line}; got ${JSON.stringify(this.diagnostics.map((d) => `${d.code}@${d.line}`))}`,
    );
  },
);

Then('there are no errors', function (this: BoardyWorld) {
  const errors = this.diagnostics.filter((d) => d.severity === 'error');
  assert.deepEqual(errors, []);
});

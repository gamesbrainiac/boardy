import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import {
  MutationError,
  parse,
  removeAgent,
  serialize,
  setAgent,
} from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

/** Text before the registry mutation, kept per scenario. */
const before = new WeakMap<BoardyWorld, string>();

/** Lines of the document with terminators. */
function linesOf(text: string): string[] {
  return text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)?.filter((l) => l !== '') ?? [];
}

/** Split a document into the lines before the top-level `key:` map, the map, and after it. */
function regions(text: string, key: string): { head: string[]; map: string[]; tail: string[] } {
  const lines = linesOf(text);
  const start = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (start < 0) return { head: lines, map: [], tail: [] };
  let end = start + 1;
  while (end < lines.length && /^[ \t]/.test(lines[end] as string)) end++;
  return { head: lines.slice(0, start), map: lines.slice(start, end), tail: lines.slice(end) };
}

const BODY = ['', '### T-001 First', 'status: ready', 'agent: backend-1', '', 'Body text.', ''];

function useBoard(world: BoardyWorld, frontmatter: readonly string[]): void {
  world.boardText = ['---', ...frontmatter, '---', ...BODY].join('\n');
  world.board = parse(world.boardText);
  before.set(world, world.boardText);
}

function original(world: BoardyWorld): string {
  const text = before.get(world);
  assert.ok(text !== undefined, 'no board: add a Given step first');
  return text;
}

function current(world: BoardyWorld): string {
  assert.ok(world.board, 'no board: add a Given step first');
  return serialize(world.board);
}

Given(
  'a board whose frontmatter has a block-style {string} map with entry {string}',
  function (this: BoardyWorld, key: string, id: string) {
    useBoard(this, [
      'boardy: 1',
      'title: Agents',
      '# who works here',
      `${key}:`,
      `  ${id}: { model: sonnet, role: backend }`,
      'lease: 30m',
    ]);
    assert.ok(this.board?.agents.has(id));
  },
);

Given('a board whose frontmatter has no {string} key', function (this: BoardyWorld, key: string) {
  useBoard(this, ['boardy: 1', 'title: Agents', 'lease: 30m']);
  assert.ok(!(key in (this.board?.frontmatter?.data ?? {})));
});

Given(
  'a registry with agents {string} and {string}',
  function (this: BoardyWorld, a: string, b: string) {
    useBoard(this, [
      'boardy: 1',
      'title: Agents',
      'agents:',
      `  ${a}: { model: sonnet }`,
      `  ${b}:`,
      '    model: haiku',
      '    role: qa',
      'lease: 30m',
    ]);
    assert.deepEqual([...(this.board?.agents.keys() ?? [])], [a, b]);
  },
);

function mutate(world: BoardyWorld, fn: () => NonNullable<BoardyWorld['board']>): void {
  try {
    world.board = fn();
  } catch (error) {
    world.error = error as Error;
  }
}

When(
  'agent {string} with model {string} is added to the registry',
  function (this: BoardyWorld, id: string, model: string) {
    const board = this.board;
    assert.ok(board, 'no board: add a Given step first');
    mutate(this, () => setAgent(board, id, { model }));
  },
);

When('agent {string} is added to the registry', function (this: BoardyWorld, id: string) {
  const board = this.board;
  assert.ok(board, 'no board: add a Given step first');
  mutate(this, () => setAgent(board, id, {}));
});

When('agent {string} is removed from the registry', function (this: BoardyWorld, id: string) {
  const board = this.board;
  assert.ok(board, 'no board: add a Given step first');
  mutate(this, () => removeAgent(board, id));
});

Then(
  'exactly one line is inserted inside the {string} map',
  function (this: BoardyWorld, key: string) {
    assert.equal(this.error, undefined);
    const was = regions(original(this), key).map;
    const now = regions(current(this), key).map;
    assert.equal(now.length, was.length + 1);
    const inserted = now.filter((l) => !was.includes(l));
    assert.equal(inserted.length, 1, `inserted: ${JSON.stringify(inserted)}`);
    assert.deepEqual(
      now.filter((l) => was.includes(l)),
      was,
    );
  },
);

Then('every line outside the {string} map is unchanged', function (this: BoardyWorld, key: string) {
  assert.equal(this.error, undefined);
  const was = regions(original(this), key);
  const now = regions(current(this), key);
  assert.deepEqual(now.head, was.head);
  assert.deepEqual(now.tail, was.tail);
});

Then(
  'registry agent {string} has model {string}',
  function (this: BoardyWorld, id: string, model: string) {
    assert.equal(this.board?.agents.get(id)?.model, model);
    assert.deepEqual(this.board?.diagnostics, []);
  },
);

Then(
  'an {string} map containing {string} is added before the closing {string}',
  function (this: BoardyWorld, key: string, id: string, fence: string) {
    assert.equal(this.error, undefined);
    const was = linesOf(original(this));
    const now = linesOf(current(this));
    const close = was.indexOf(`${fence}\n`, 1);
    assert.ok(close > 0);
    // Everything up to the closing fence is kept; the map sits right before it.
    assert.deepEqual(now.slice(0, close), was.slice(0, close));
    const added = now.slice(close, now.indexOf(`${fence}\n`, 1));
    assert.equal(added[0], `${key}:\n`);
    assert.ok(added.slice(1).some((l) => l.trimStart().startsWith(`${id}:`)));
    assert.ok(this.board?.agents.has(id));
  },
);

Then('the task body lines are unchanged', function (this: BoardyWorld) {
  const was = linesOf(original(this));
  const now = linesOf(current(this));
  const body = was.length - was.indexOf('---\n', 1) - 1;
  assert.deepEqual(now.slice(-body), was.slice(-body));
});

Then('the registry contains only {string}', function (this: BoardyWorld, id: string) {
  assert.equal(this.error, undefined);
  assert.deepEqual([...(this.board?.agents.keys() ?? [])], [id]);
});

Then('the mutation fails with error code {string}', function (this: BoardyWorld, code: string) {
  assert.ok(this.error instanceof MutationError, `expected MutationError, got ${this.error}`);
  assert.equal(this.error.code, code);
});

Then('the board is unchanged', function (this: BoardyWorld) {
  assert.equal(current(this), original(this));
});

Then('agent {string} has tokens {int}', function (this: BoardyWorld, id: string, tokens: number) {
  assert.equal(this.board?.agents.get(id)?.tokens, tokens);
});

When(
  'agent {string} is updated with role {string}',
  function (this: BoardyWorld, id: string, role: string) {
    const board = this.board;
    assert.ok(board, 'no board: add a "When it is parsed" step first');
    mutate(this, () => setAgent(board, id, { role }));
  },
);

Then('its entry is {string}', function (this: BoardyWorld, entry: string) {
  assert.equal(this.error, undefined);
  assert.ok(
    current(this).includes(entry),
    `no line "${entry}" in ${JSON.stringify(current(this))}`,
  );
});

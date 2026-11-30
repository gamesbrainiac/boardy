import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import {
  addTask,
  appendLog,
  parse,
  serialize,
  setField,
} from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

/** Text before the mutation, kept per scenario so the shared world stays format-agnostic. */
const before = new WeakMap<BoardyWorld, string>();

/** Lines (with terminators) that differ once the common prefix and suffix are removed. */
function changedLineCount(a: string, b: string): number {
  const x = a.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)?.filter((l) => l !== '') ?? [];
  const y = b.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)?.filter((l) => l !== '') ?? [];
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  let tail = 0;
  while (
    tail < x.length - head &&
    tail < y.length - head &&
    x[x.length - 1 - tail] === y[y.length - 1 - tail]
  )
    tail++;
  return Math.max(x.length - head - tail, y.length - head - tail);
}

Given('a board with {int} tasks', function (this: BoardyWorld, count: number) {
  const lines = ['---', 'boardy: 1', 'title: Twenty', '---', ''];
  for (let n = 1; n <= count; n++) {
    const id = `T-${String(n).padStart(3, '0')}`;
    lines.push(`### ${id} Task number ${n}`, 'status: ready', 'priority: medium', '');
    lines.push(`Body text for ${id}.`, '');
  }
  this.boardText = lines.join('\n');
  this.board = parse(this.boardText);
  assert.equal(this.board.tasks.length, count);
});

When(
  "task {word}'s status is changed from {word} to {word}",
  function (this: BoardyWorld, id: string, from: string, to: string) {
    assert.ok(this.board, 'no board: add a Given step first');
    assert.equal(this.board.tasks.find((t) => t.id === id)?.status, from);
    before.set(this, serialize(this.board));
    this.board = setField(this.board, id, 'status', to);
  },
);

Then(
  'the line diff between before and after contains exactly {int} changed line(s)',
  function (this: BoardyWorld, count: number) {
    const original = before.get(this);
    assert.ok(original !== undefined && this.board, 'no mutation was applied');
    assert.equal(changedLineCount(original, serialize(this.board)), count);
  },
);

Then('task {string} has status {string}', function (this: BoardyWorld, id: string, status: string) {
  assert.equal(this.board?.tasks.find((t) => t.id === id)?.status, status);
});

/** Lines of the document with terminators, for comparing regions across a mutation. */
function linesOf(text: string): string[] {
  return text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)?.filter((l) => l !== '') ?? [];
}

Given('a board whose task {string} has no Log section', function (this: BoardyWorld, id: string) {
  this.boardText = [
    '---',
    'boardy: 1',
    'title: Logs',
    '---',
    '',
    '### T-001 First',
    'status: ready',
    '',
    'Log:',
    '- 2026-11-30T20:00:00Z backend-1: Earlier',
    '',
    '### T-002 Second',
    'status: doing',
    '',
    '### T-003 Third',
    'status: ready',
    '',
  ].join('\n');
  this.board = parse(this.boardText);
  assert.equal(this.board.tasks.find((t) => t.id === id)?.log.length, 0);
});

When(
  'a log entry is appended to task {string} by agent {string} at {string} with message {string}',
  function (this: BoardyWorld, id: string, agent: string, timestamp: string, message: string) {
    assert.ok(this.board, 'no board: add a Given step first');
    before.set(this, serialize(this.board));
    this.board = appendLog(this.board, id, { timestamp, agent, message });
  },
);

Then(
  'task {string} ends with a {string} line followed by {string}',
  function (this: BoardyWorld, id: string, marker: string, entry: string) {
    assert.ok(this.board);
    const span = this.board.tasks.find((t) => t.id === id)?.span;
    assert.ok(span);
    const lines = this.board.cst.lines.slice(span.range.start, span.range.end).map((l) => l.text);
    while (lines.at(-1) === '') lines.pop();
    assert.deepEqual(lines.slice(-2), [marker, entry]);
  },
);

Then("no other task's lines changed", function (this: BoardyWorld) {
  const original = before.get(this);
  assert.ok(original !== undefined && this.board);
  const was = parse(original);
  for (const task of was.tasks) {
    if (task.id === 'T-002') continue;
    const now: (typeof was.tasks)[number] | undefined = this.board.tasks.find(
      (t) => t.id === task.id,
    );
    assert.ok(now, `${task.id} vanished`);
    const slice = (b: typeof was, s: typeof task.span) =>
      b.cst.lines.slice(s.range.start, s.range.end).map((l) => l.text + l.eol);
    assert.deepEqual(slice(this.board, now.span), slice(was, task.span));
  }
  assert.ok(linesOf(original).length > 0);
});

Given('a board whose highest numeric task id with prefix T is T-012', function (this: BoardyWorld) {
  this.boardText = [
    '---',
    'boardy: 1',
    'title: Ids',
    '---',
    '',
    '### T-003 Old',
    'status: done',
    '',
    '### T-012 Newest',
    'status: ready',
    '',
  ].join('\n');
  this.board = parse(this.boardText);
  assert.equal(this.board.tasks.length, 2);
});

When('a task is added without an explicit id', function (this: BoardyWorld) {
  assert.ok(this.board, 'no board: add a Given step first');
  before.set(this, serialize(this.board));
  this.board = addTask(this.board, { title: 'Brand new', fields: { status: 'ready' } });
});

Then(
  'it receives id {string} and is appended at the end of the document',
  function (this: BoardyWorld, id: string) {
    const original = before.get(this);
    assert.ok(original !== undefined && this.board);
    const out = serialize(this.board);
    assert.ok(out.startsWith(original), 'existing text must be an unchanged prefix');
    assert.equal(this.board.tasks.at(-1)?.id, id);
    assert.equal(this.board.tasks.at(-1)?.title, 'Brand new');
  },
);

import assert from 'node:assert/strict';
import { Then } from '@cucumber/cucumber';
import type { Task } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

function taskOf(world: BoardyWorld, id: string): Task {
  assert.ok(world.board, 'board not parsed: add a "When it is parsed" step first');
  const task = world.board.tasks.find((t) => t.id === id);
  assert.ok(task, `no task ${id}; got ${world.board.tasks.map((t) => t.id)}`);
  return task;
}

const SCALARS = ['status', 'agent', 'lease', 'group', 'priority', 'created', 'updated'] as const;
type Scalar = (typeof SCALARS)[number];

Then(
  'task {string} is titled {string} with status {string}',
  function (this: BoardyWorld, id: string, title: string, status: string) {
    const task = taskOf(this, id);
    assert.equal(task.title, title);
    assert.equal(task.status, status);
  },
);

Then('task {string} has no group', function (this: BoardyWorld, id: string) {
  assert.equal(taskOf(this, id).group, undefined);
});

Then(
  'task {string} has field {string} {string}',
  function (this: BoardyWorld, id: string, key: string, value: string) {
    assert.ok((SCALARS as readonly string[]).includes(key), `not a scalar field: ${key}`);
    assert.equal(taskOf(this, id)[key as Scalar], value);
  },
);

Then(
  'task {string} has depends {string} as a list',
  function (this: BoardyWorld, id: string, raw: string) {
    assert.deepEqual(
      taskOf(this, id).depends,
      raw.split(',').map((s) => s.trim()),
    );
  },
);

Then(
  'task {string} has tags {string} as a list',
  function (this: BoardyWorld, id: string, raw: string) {
    assert.deepEqual(
      taskOf(this, id).tags,
      raw.split(',').map((s) => s.trim()),
    );
  },
);

Then(
  'task {string} preserves unknown field {string} {string}',
  function (this: BoardyWorld, id: string, key: string, value: string) {
    const hit = taskOf(this, id).unknownFields.find((f) => f.key === key);
    assert.equal(hit?.value, value);
  },
);

Then(
  'the section {string} contains line {int}',
  function (this: BoardyWorld, title: string, line: number) {
    assert.ok(this.board);
    const section = this.board.cst.sections.find((s) => s.title === title);
    assert.ok(section, `no section ${title}`);
    assert.ok(line - 1 >= section.range.start && line - 1 < section.range.end);
  },
);

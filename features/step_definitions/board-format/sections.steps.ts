import assert from 'node:assert/strict';
import { Then } from '@cucumber/cucumber';
import { serialize } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

function taskOf(world: BoardyWorld, id: string) {
  assert.ok(world.board, 'board not parsed: add a "When it is parsed" step first');
  const task = world.board.tasks.find((t) => t.id === id);
  assert.ok(task, `no task ${id}`);
  return task;
}

Then(
  'task {string} has acceptance progress {int} of {int}',
  function (this: BoardyWorld, id: string, done: number, total: number) {
    assert.deepEqual(taskOf(this, id).acceptanceProgress, { done, total });
  },
);

Then(
  'task {string} has a log entry {string} {string} {string}',
  function (this: BoardyWorld, id: string, timestamp: string, agent: string, message: string) {
    const hit = taskOf(this, id).log.find((e) => e.timestamp === timestamp);
    assert.equal(hit?.agent, agent);
    assert.equal(hit?.message, message);
  },
);

Then('the board serializes to its source', function (this: BoardyWorld) {
  assert.ok(this.board);
  assert.equal(serialize(this.board), this.boardText);
});

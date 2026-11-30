import assert from 'node:assert/strict';
import { Then } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

function stateOf(world: BoardyWorld, id: string): string | undefined {
  assert.ok(world.derived, 'states not computed: add a "When derived states are computed" step');
  return world.derived.get(id);
}

Then('task {string} is derived as {string}', function (this: BoardyWorld, id: string, s: string) {
  assert.equal(stateOf(this, id), s);
});

Then(
  'task {string} is not derived as {string}',
  function (this: BoardyWorld, id: string, s: string) {
    const actual = stateOf(this, id);
    assert.ok(actual !== undefined, `no derived state for ${id}`);
    assert.notEqual(actual, s);
  },
);

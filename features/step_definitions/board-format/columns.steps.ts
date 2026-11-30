import assert from 'node:assert/strict';
import { Then } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

function parsed(world: BoardyWorld) {
  assert.ok(world.board, 'board not parsed: add a "When it is parsed" step first');
  return world.board;
}

Then('the board has columns {string}', function (this: BoardyWorld, expected: string) {
  const actual = parsed(this)
    .columns.map((c) => `${c.id}:${c.kind}`)
    .join(', ');
  assert.equal(actual, expected);
});

Then(
  'column {string} has a wip limit of {int}',
  function (this: BoardyWorld, id: string, wip: number) {
    assert.equal(parsed(this).columns.find((c) => c.id === id)?.wip, wip);
  },
);

Then(
  'agent {string} has model {string} and role {string}',
  function (this: BoardyWorld, id: string, model: string, role: string) {
    const agent = parsed(this).agents.get(id);
    assert.ok(agent, `no agent ${id}`);
    assert.equal(agent.model, model);
    assert.equal(agent.role, role);
  },
);

import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { type HistoryEvent, history, parse } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

interface Result {
  events: HistoryEvent[];
  unknown: ReadonlySet<string>;
}
const results = new WeakMap<BoardyWorld, Result>();

const HEAD = '---\nboardy: 1\ntitle: T\n---\n\n';

function task(id: string, status: string, log: readonly string[]): string {
  const logBlock = log.length > 0 ? `Log:\n${log.join('\n')}\n` : '';
  return `### ${id} Task\nstatus: ${status}\n\n${logBlock}\n`;
}

function run(world: BoardyWorld): Result {
  assert.ok(world.boardText !== undefined, 'no board: add a Given step first');
  const r = history(parse(world.boardText));
  results.set(world, r);
  return r;
}

function got(world: BoardyWorld): Result {
  const r = results.get(world);
  assert.ok(r, 'history not reconstructed: add a When step first');
  return r;
}

Given(
  'a task whose Log contains `heartbeat` and `red: tests fail` and no transition messages',
  function (this: BoardyWorld) {
    this.boardText =
      HEAD +
      task('T-001', 'active', [
        '- 2026-11-30T21:00:00Z a: heartbeat',
        '- 2026-11-30T21:01:00Z a: red: tests fail',
      ]);
  },
);

Given('a task Log line `- 2026-11-30T21:10:00Z a: moved to qa`', function (this: BoardyWorld) {
  this.boardText = HEAD + task('T-001', 'active', ['- 2026-11-30T21:10:00Z a: moved to qa']);
});

Given(
  'T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`',
  function (this: BoardyWorld) {
    this.boardText =
      HEAD +
      task('T-001', 'done', [
        '- 2026-11-30T21:00:00Z a: claimed',
        '- 2026-11-30T22:00:00Z a: done',
      ]);
  },
);

Given(
  'T-002 claimed at 2026-11-30T20:00:00Z and T-001 claimed at 2026-11-30T21:00:00Z',
  function (this: BoardyWorld) {
    this.boardText =
      HEAD +
      task('T-001', 'active', ['- 2026-11-30T21:00:00Z a: claimed']) +
      task('T-002', 'active', ['- 2026-11-30T20:00:00Z a: claimed']);
  },
);

Given(
  'T-002 listed before T-001 in the file, T-002 depending on T-001, and both with `done` at 2026-11-30T23:00:00Z',
  function (this: BoardyWorld) {
    this.boardText =
      HEAD +
      `### T-002 Task\nstatus: done\ndepends: T-001\n\nLog:\n- 2026-11-30T23:00:00Z a: done\n\n` +
      task('T-001', 'done', ['- 2026-11-30T23:00:00Z a: done']);
  },
);

Given('T-003 in a done-kind column with no Log section', function (this: BoardyWorld) {
  this.boardText = HEAD + task('T-003', 'done', []);
});

When('its history is reconstructed', function (this: BoardyWorld) {
  run(this);
});

When('the board history is reconstructed', function (this: BoardyWorld) {
  run(this);
});

Then('it has no transition events', function (this: BoardyWorld) {
  assert.deepEqual(got(this).events, []);
});

Then(
  'it has one event of kind `move` with column `qa` at 2026-11-30T21:10:00Z by agent `a`',
  function (this: BoardyWorld) {
    assert.deepEqual(got(this).events, [
      {
        timestamp: '2026-11-30T21:10:00Z',
        taskId: 'T-001',
        agent: 'a',
        kind: 'move',
        column: 'qa',
      },
    ]);
  },
);

Then(
  'the events are claimed at 2026-11-30T21:00:00Z by `a`, then done at 2026-11-30T22:00:00Z by `a`',
  function (this: BoardyWorld) {
    assert.deepEqual(
      got(this).events.map((e) => [e.kind, e.timestamp, e.agent]),
      [
        ['claimed', '2026-11-30T21:00:00Z', 'a'],
        ['done', '2026-11-30T22:00:00Z', 'a'],
      ],
    );
  },
);

Then('the T-002 event comes before the T-001 event', function (this: BoardyWorld) {
  assert.deepEqual(
    got(this).events.map((e) => e.taskId),
    ['T-002', 'T-001'],
  );
});

Then('the T-001 event comes before the T-002 event', function (this: BoardyWorld) {
  assert.deepEqual(
    got(this).events.map((e) => e.taskId),
    ['T-001', 'T-002'],
  );
});

Then('T-003 is reported as having unknown history', function (this: BoardyWorld) {
  assert.ok(got(this).unknown.has('T-003'));
});

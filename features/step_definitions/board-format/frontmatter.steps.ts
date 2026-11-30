import assert from 'node:assert/strict';
import { Then, When } from '@cucumber/cucumber';
import { parse, serialize, validate } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

const roundTrips = new WeakMap<BoardyWorld, { input: string; output: string }>();

When('the board is parsed and serialized without mutation', function (this: BoardyWorld) {
  const input = this.boardText as string;
  assert.notEqual(input, undefined, 'no board text: add a Given step first');
  this.board = parse(input);
  this.diagnostics = this.board.diagnostics;
  roundTrips.set(this, { input, output: serialize(this.board) });
});

Then('the output is byte-identical to the input', function (this: BoardyWorld) {
  const trip = roundTrips.get(this);
  assert.ok(trip, 'nothing serialized');
  assert.equal(trip.output, trip.input);
});

Then(
  'validation reports warning {word} {word} for {string}',
  function (this: BoardyWorld, code: string, name: string, key: string) {
    assert.ok(this.board, 'board not parsed');
    const found = validate(this.board).filter((d) => d.code === code);
    const hit = found.find(
      (d) => d.name === name && d.severity === 'warning' && d.message.includes(`"${key}"`),
    );
    assert.ok(hit, `expected warning ${code} for ${key}; got ${JSON.stringify(found)}`);
  },
);

Then('no warning is reported for {string}', function (this: BoardyWorld, key: string) {
  const hits = this.diagnostics.filter((d) => d.severity === 'warning' && d.message.includes(key));
  assert.deepEqual(hits, []);
});

Then(
  'parsing reports error {word} {word} at line {int}',
  function (this: BoardyWorld, code: string, name: string, line: number) {
    const hit = this.diagnostics.find(
      (d) => d.code === code && d.name === name && d.severity === 'error' && d.line === line,
    );
    assert.ok(hit, `expected ${code} at line ${line}; got ${JSON.stringify(this.diagnostics)}`);
  },
);

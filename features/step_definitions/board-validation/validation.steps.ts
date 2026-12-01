import assert from 'node:assert/strict';
import { Then } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

Then(
  'the diagnostic has code {word}, severity {word}, and line {int}',
  function (this: BoardyWorld, code: string, severity: string, line: number) {
    const hit = this.diagnostics.find((d) => d.code === code);
    assert.ok(hit, `no ${code} in ${JSON.stringify(this.diagnostics.map((d) => d.code))}`);
    assert.equal(hit.severity, severity);
    assert.equal(hit.line, line);
    assert.ok(hit.column >= 1, 'column is 1-based');
  },
);

Then(
  'the model contains {int} tasks and {int} {word} diagnostic',
  function (this: BoardyWorld, tasks: number, count: number, code: string) {
    assert.equal(this.board?.tasks.length, tasks);
    assert.equal(this.diagnostics.filter((d) => d.code === code).length, count);
  },
);

Then(
  'the {word} message mentions {string}',
  function (this: BoardyWorld, code: string, text: string) {
    const hit = this.diagnostics.find((d) => d.code === code);
    assert.ok(hit, `no ${code} reported`);
    assert.ok(hit.message.includes(text), `"${hit.message}" does not mention "${text}"`);
  },
);

Then("error {word} is reported at that entry's line", function (this: BoardyWorld, code: string) {
  const hit = this.diagnostics.find((d) => d.code === code);
  assert.ok(hit, `no ${code} in ${JSON.stringify(this.diagnostics.map((d) => d.code))}`);
  assert.equal(hit.severity, 'error');
  const entry = (this.boardText ?? '').split('\n').findIndex((l) => l.includes('tokens:'));
  assert.ok(entry >= 0, 'no entry with tokens in the board');
  assert.equal(hit.line, entry + 1);
});

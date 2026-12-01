import { type Board, parse } from '@boardy/core';
import { expect } from '@playwright/test';
import { resolveBoard, toViewModel, type ViewModel } from '../src/view-model.ts';
import { Given, Then, When } from './fixtures.ts';

// Non-browser scenarios: no `page` fixture is requested, so no browser is launched.
// Steps of one scenario run sequentially in one worker and Given resets the state.
let source: string | undefined;
let model: Board | undefined;
let vm: ViewModel | undefined;

const NOW = new Date('2026-11-30T21:30:00Z');
const board = (title: string, tasks: string[]) =>
  `---\nboardy: 1\ntitle: ${title}\n---\n\n${tasks.join('\n')}`;
const task = (id: string, status = 'backlog') => `### ${id} Task ${id}\nstatus: ${status}\n`;
const ids = (list: string) => list.split(',').map((s) => s.trim());

Given(
  'a <boardy-board> source titled {string} with {int} tasks',
  ({ board: _board }, title: string, n: number) => {
    source = board(
      title,
      Array.from({ length: n }, (_, i) => task(`T-00${i + 1}`)),
    );
    model = undefined;
  },
);

Given('a board source with tasks {string}', ({ board: _board }, list: string) => {
  source = board(
    'Source',
    ids(list).map((id) => task(id)),
  );
  model = undefined;
});

Given('a board model with tasks {string}', ({ board: _board }, list: string) => {
  model = parse(
    board(
      'Model',
      ids(list).map((id) => task(id)),
    ),
  );
});

Given(
  '{int} tasks of which {int} are in a done-kind column and {int} are in a cancelled-kind column',
  ({ board: _board }, total: number, done: number, cancelled: number) => {
    const status = (i: number) =>
      i < done ? 'done' : i < done + cancelled ? 'cancelled' : 'backlog';
    source = board(
      'Progress',
      Array.from({ length: total }, (_, i) =>
        task(`T-${String(i + 1).padStart(3, '0')}`, status(i)),
      ),
    );
    model = undefined;
  },
);

When('the view model is built from the source', () => {
  vm = toViewModel(resolveBoard({ source }), NOW);
});

When('the view model is built from both', () => {
  vm = toViewModel(resolveBoard({ source, board: model }), NOW);
});

Then('the header shows {string}', ({ board: _board }, title: string) => {
  expect(vm?.header.title).toBe(title);
});

Then('{int} task cards are in the view model', ({ board: _board }, n: number) => {
  expect(vm?.cards).toHaveLength(n);
});

Then('the view model cards are {string}', ({ board: _board }, list: string) => {
  expect(vm?.cards.map((c) => c.id)).toEqual(ids(list));
});

Then('the header shows {int}% progress', ({ board: _board }, pct: number) => {
  expect(vm?.header.progress.percent).toBe(pct);
});

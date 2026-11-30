import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const NOW = '2026-11-30T21:30:00Z';
const FUTURE = '2026-11-30T23:30:00Z';

const doc = (columns: string, agents: string, tasks: string[]) =>
  `---\nboardy: 1\ntitle: Cards\ncolumns:\n${columns}\n${agents}---\n\n${tasks.join('\n')}`;
const COLUMNS = [
  '  - { id: todo, kind: backlog }',
  '  - { id: doing, kind: active, wip: 2 }',
  '  - { id: done, kind: done }',
].join('\n');

const card = (page: Page, id: string) => page.locator(`boardy-board [data-task-id="${id}"]`);
const column = (page: Page, id: string) => page.locator(`boardy-board [data-column-id="${id}"]`);

async function mount(page: Page, source: string, now: string): Promise<void> {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, n]) =>
      (
        window as unknown as { __harness: { mount(s: string, n?: string): Promise<void> } }
      ).__harness.mount(s as string, n),
    [source, now] as const,
  );
}

const chipColor = (page: Page, id: string) =>
  card(page, id)
    .locator('[data-agent-chip]')
    .evaluate((el) => getComputedStyle(el).backgroundColor);

let colors: string[] = [];
let pageErrors: string[] = [];

Given(
  'a board where column {string} has wip {int} and holds {int} tasks',
  ({ board }, _col: string, wip: number, n: number) => {
    const cols = COLUMNS.replace('wip: 2', `wip: ${wip}`);
    board.now = NOW;
    board.source = doc(
      cols,
      '',
      Array.from({ length: n }, (_, i) => `### T-00${i + 1} Task ${i + 1}\nstatus: doing\n`),
    );
  },
);

Given(
  'a board with a task {word} with status {string} and no {string} column',
  ({ board }, id: string, status: string, _col: string) => {
    board.now = NOW;
    board.source = doc(COLUMNS, '', [`### ${id} Lost\nstatus: ${status}\n`]);
  },
);

Given(
  'task {word} with agent {string}, registry model {string} and a future lease',
  ({ board }, id: string, agent: string, model: string) => {
    board.now = NOW;
    board.source = doc(COLUMNS, `agents:\n  ${agent}: { model: ${model} }\n`, [
      `### ${id} Claimed\nstatus: doing\nagent: ${agent}\nlease: ${FUTURE}\n`,
    ]);
  },
);

Given(
  'task {word} depending on {word} \\(active) and {word} \\(done)',
  ({ board }, id: string, active: string, done: string) => {
    board.now = NOW;
    board.source = doc(COLUMNS, '', [
      `### ${done} Finished\nstatus: done\n`,
      `### ${active} Working\nstatus: doing\n`,
      `### ${id} Waiting\nstatus: todo\ndepends: ${active}, ${done}\n`,
    ]);
  },
);

When('the board renders twice', async ({ page, board }) => {
  colors = [];
  for (let i = 0; i < 2; i++) {
    await mount(page, board.source, board.now ?? NOW);
    colors.push(await chipColor(page, 'T-003'));
  }
});

When('the user clicks, double-clicks and drags every card', async ({ page }) => {
  pageErrors = [];
  await page.evaluate(() => {
    const w = window as unknown as { __events: string[] };
    w.__events = [];
    for (const type of ['boardy-change', 'boardy-update', 'boardy-edit', 'boardy-mutate']) {
      document.addEventListener(type, () => w.__events.push(type), true);
    }
  });
  const cards = page.locator('boardy-board [data-task-id]');
  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    const c = cards.nth(i);
    await c.click();
    await c.dblclick();
    await c.dragTo(page.locator('boardy-board [data-column-id]').last());
  }
});

Then('the header of column {string} shows {string}', async ({ page }, id: string, text: string) => {
  await expect(column(page, id).locator('[data-column-header]')).toContainText(text);
});

Then(
  'the header of column {string} has the WIP-exceeded warning style',
  async ({ page }, id: string) => {
    await expect(column(page, id).locator('[data-wip]')).toHaveAttribute('data-exceeded', 'true');
  },
);

Then('the last column is {string} and holds {word}', async ({ page }, name: string, id: string) => {
  const last = page.locator('boardy-board [data-column-id]').last();
  await expect(last.locator('[data-column-header]')).toContainText(name);
  await expect(last.locator(`[data-task-id="${id}"]`)).toHaveCount(1);
});

Then(
  'the agent chip on {word} shows {string} with model {string}',
  async ({ page }, id: string, inits: string, model: string) => {
    const chip = card(page, id).locator('[data-agent-chip]');
    await expect(chip).toContainText(inits);
    await expect(chip).toContainText(model);
  },
);

Then(
  'the card {word} lists {string} as blocking but not {string}',
  async ({ page }, id: string, yes: string, no: string) => {
    const blockers = card(page, id).locator('[data-blockers]');
    await expect(blockers).toContainText(yes);
    await expect(blockers).not.toContainText(no);
  },
);

Then('both renders give the agent chip of {word} the same color', ({ board: _b }, _id: string) => {
  expect(colors).toHaveLength(2);
  expect(colors[0]).toMatch(/^rgb/);
  expect(colors[1]).toBe(colors[0]);
});

Then('no task data changed and no mutation event was emitted', async ({ page, board }) => {
  const events = await page.evaluate(() => (window as unknown as { __events: string[] }).__events);
  expect(events).toEqual([]);
  expect(pageErrors).toEqual([]);
  const before = await page.locator('boardy-board [data-task-id]').count();
  expect(before).toBeGreaterThan(0);
  await expect(
    page.locator(
      'boardy-board input, boardy-board textarea, boardy-board select, boardy-board [contenteditable], boardy-board [draggable="true"]',
    ),
  ).toHaveCount(0);
  // The same source renders the same cards: nothing was edited.
  const ids = await page
    .locator('boardy-board [data-task-id]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-task-id')));
  expect([...ids].sort()).toEqual(
    (board.source.match(/^### (\S+)/gm) ?? []).map((l) => l.slice(4)).sort(),
  );
});

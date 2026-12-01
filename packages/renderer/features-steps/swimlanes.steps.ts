import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const head = (columns: string) => `---\nboardy: 1\ncolumns:\n${columns}\n---\n\n`;
const COLS = ['todo', 'doing', 'done']
  .map((id, i) => `  - { id: ${id}, kind: ${['backlog', 'active', 'done'][i]} }`)
  .join('\n');
const task = (id: string, extra: string) => `### ${id} t\nstatus: todo\n${extra}\n`;

Given(
  /^tasks T-001 and T-003 with agent `a`, T-002 with agent `b`, and T-004 with no agent$/,
  ({ board }) => {
    board.source =
      head(COLS) +
      [
        task('T-001', 'agent: a'),
        task('T-002', 'agent: b'),
        task('T-003', 'agent: a'),
        task('T-004', ''),
      ].join('\n');
  },
);

Given(
  /^a board with columns todo, doing, and done, and tasks in groups `api` and `ui`$/,
  ({ board }) => {
    board.source =
      head(COLS) + [task('T-001', 'group: ui'), task('T-002', 'group: api')].join('\n');
  },
);

When(/^lanes are set to `(group|agent)`$/, async ({ page, board }, by: string) => {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([source]) =>
      (window as unknown as { __harness: { mount(s: string): Promise<void> } }).__harness.mount(
        source as string,
      ),
    [board.source] as const,
  );
  await page.locator(`boardy-board [data-lane-mode="${by}"]`).click();
});

Then(
  /^the lanes appear in the order `a`, `b`, "\(none\)", and lane `a` contains T-001 and T-003$/,
  async ({ page }) => {
    const lanes = page.locator('boardy-board [data-lane]');
    await expect(lanes).toHaveCount(3);
    await expect(
      lanes.evaluateAll((els) => els.map((e) => e.getAttribute('data-lane'))),
    ).resolves.toEqual(['a', 'b', '(none)']);
    const ids = await lanes
      .first()
      .locator('[data-task-id]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-task-id')));
    expect(ids).toEqual(['T-001', 'T-003']);
  },
);

Then(/^both lanes show the columns todo, doing, and done in that order$/, async ({ page }) => {
  const lanes = page.locator('boardy-board [data-lane]');
  await expect(lanes).toHaveCount(2);
  for (const lane of await lanes.all()) {
    const cols = await lane
      .locator('[data-column-id]')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-column-id')));
    expect(cols).toEqual(['todo', 'doing', 'done']);
  }
});

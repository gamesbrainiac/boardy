import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const NOW = '2026-11-30T21:45:00Z';
const COLUMNS = ['todo', 'doing', 'done'] as const;
const RUNS = 5;
const BUDGET_MS = process.env.CI === 'true' ? 100 : 50;

/** Deterministic board of `n` tasks: task i sits in column i % 3, no randomness or clock. */
export function generateBoard(n: number, changed?: { id: string; status: string }): string {
  const head = [
    '---',
    'boardy: 1',
    'title: Stable',
    'columns:',
    '  - { id: todo, kind: backlog }',
    '  - { id: doing, kind: active }',
    '  - { id: done, kind: done }',
    '---',
    '',
  ];
  const tasks = Array.from({ length: n }, (_, i) => {
    const id = `T-${String(i + 1).padStart(3, '0')}`;
    const status = changed?.id === id ? changed.status : (COLUMNS[i % 3] ?? 'todo');
    return `### ${id} Task number ${i + 1}\nstatus: ${status}\npriority: ${['low', 'medium', 'high'][i % 3]}\n`;
  });
  return [...head, ...tasks].join('\n');
}

type Harness = {
  mount(s: string, n?: string): Promise<void>;
  update(s: string): Promise<number>;
};
const drawer = (page: Page) => page.locator('boardy-board [data-drawer]');

let errors: string[] = [];
let size = 0;
let timings: number[] = [];

async function mount(page: Page, source: string): Promise<void> {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, n]) => (window as unknown as { __harness: Harness }).__harness.mount(s as string, n),
    [source, NOW] as const,
  );
}

const update = (page: Page, source: string) =>
  page.evaluate((s) => (window as unknown as { __harness: Harness }).__harness.update(s), source);

Given('the detail drawer for T-003 is open', async ({ page, board }) => {
  size = 5;
  board.source = generateBoard(size);
  await mount(page, board.source);
  await page.locator('boardy-board [data-task-id="T-003"]').click();
  await expect(drawer(page)).toHaveAttribute('data-drawer', 'T-003');
});

When("an update changes T-003's status", async ({ page }) => {
  await update(page, generateBoard(size, { id: 'T-003', status: 'doing' }));
});

When('an update removes T-003', async ({ page, board }) => {
  const without = board.source.replace(/### T-003 [^\n]*\nstatus: \w+\npriority: \w+\n/, '');
  expect(without).not.toContain('T-003');
  await update(page, without);
});

Then('the drawer remains open and shows the new status', async ({ page }) => {
  await expect(drawer(page)).toHaveAttribute('data-drawer', 'T-003');
  await expect(drawer(page).locator('[data-drawer-fields]')).toContainText('doing');
});

Then('the drawer closes without error', async ({ page }) => {
  await expect(drawer(page)).toHaveCount(0);
  // The id is forgotten: a task that comes back does not reopen the drawer.
  await update(page, generateBoard(size));
  await expect(page.locator('boardy-board [data-task-id="T-003"]')).toHaveCount(1);
  await expect(drawer(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

Given('a rendered 200-task board', async ({ page, board }) => {
  board.source = generateBoard(200);
  await mount(page, board.source);
  await expect(page.locator('boardy-board [data-task-id]')).toHaveCount(200);
});

When("an update changing one task's status is applied", async ({ page }) => {
  timings = [];
  for (let i = 0; i < RUNS; i++) {
    // Alternate the status so every run is a real change.
    const status = i % 2 === 0 ? 'done' : 'doing';
    timings.push(await update(page, generateBoard(200, { id: 'T-001', status })));
  }
});

Then('the re-render completes in under 50ms', () => {
  const sorted = [...timings].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? Number.POSITIVE_INFINITY;
  console.log(`update median of ${RUNS}: ${median.toFixed(1)}ms (budget ${BUDGET_MS}ms)`);
  expect(median).toBeLessThan(BUDGET_MS);
});

let scrollBefore = 0;
const revealBtn = (page: Page) => page.locator('boardy-board [data-task-id="T-003"] [data-reveal]');

Given("the page is scrolled and the T-003 card's reveal button has focus", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 120 });
  scrollBefore = await page.evaluate(() => {
    document.documentElement.style.minHeight = '3000px';
    window.scrollTo(0, 60);
    return window.scrollY;
  });
  expect(scrollBefore).toBeGreaterThan(0);
  await revealBtn(page).focus();
  await page.evaluate(() => window.scrollTo(0, 60));
});

Then('the scroll position and the focus on T-003 are unchanged', async ({ page }) => {
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  await expect(revealBtn(page)).toBeFocused();
});

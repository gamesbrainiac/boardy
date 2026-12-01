import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const head = '---\nboardy: 1\ntitle: Timeline\ncolumns:\n  - { id: todo, kind: backlog }\n---\n\n';
const task = (id: string, log: string[]) =>
  `### ${id} Task ${id}\nstatus: todo\n\nLog:\n${log.map((l) => `- ${l}`).join('\n')}\n\n`;

interface Harness {
  __harness: { mount(s: string, n?: string, a?: Record<string, string>): Promise<void> };
}

async function mount(page: Page, source: string, now?: string): Promise<void> {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, n]) =>
      (window as unknown as Harness).__harness.mount(s as string, n as string | undefined, {
        view: 'timeline',
      }),
    [source, now] as const,
  );
}

const entries = (page: Page) => page.locator('boardy-board boardy-timeline [data-entry]');

Given(
  'T-001 logged at 2026-11-30T21:04:00Z and T-002 logged at 2026-11-30T22:10:00Z',
  ({ board }) => {
    board.now = '2026-11-30T23:00:00Z';
    board.attrs = { view: 'timeline' };
    board.source =
      head +
      task('T-001', ['2026-11-30T21:04:00Z a: one']) +
      task('T-002', ['2026-11-30T22:10:00Z a: two']);
  },
);

Given(
  'an entry logged at 2026-11-30T21:04:00Z and now set to 2026-11-30T21:34:00Z',
  ({ board }) => {
    board.now = '2026-11-30T21:34:00Z';
    board.attrs = { view: 'timeline' };
    board.source = head + task('T-001', ['2026-11-30T21:04:00Z a: one']);
  },
);

Given('log entries by agents a and b', async ({ page }) => {
  await mount(
    page,
    head + task('T-001', ['2026-11-30T21:04:00Z a: one', '2026-11-30T21:05:00Z b: two']),
    '2026-11-30T21:34:00Z',
  );
});

Given('a timeline entry for T-002', async ({ page }) => {
  await mount(
    page,
    head +
      task('T-001', ['2026-11-30T21:04:00Z a: one']) +
      task('T-002', ['2026-11-30T22:10:00Z a: two']),
    '2026-11-30T23:00:00Z',
  );
});

When('the timeline view renders', async ({ page, board }) => {
  if (board.source !== '') await mount(page, board.source, board.now);
  await expect(page.locator('boardy-board boardy-timeline [data-entry]').first()).toBeVisible();
});

When('the agent filter is set to b', async ({ page }) => {
  await page.locator('boardy-timeline [data-filter="agent"]').selectOption('b');
});

When('the user activates it', async ({ page }) => {
  const entry = entries(page).filter({ hasText: 'T-002' });
  await entry.focus();
  await page.keyboard.press('Enter');
});

Then('the T-002 entry appears before the T-001 entry', async ({ page }) => {
  await expect(entries(page).first()).toHaveAttribute('data-task-id', 'T-002');
  await expect(entries(page).nth(1)).toHaveAttribute('data-task-id', 'T-001');
});

Then('the entry shows {string}', async ({ page }, text: string) => {
  await expect(entries(page).first().locator('[data-relative]')).toHaveText(text);
});

Then('only entries by b are listed', async ({ page }) => {
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page).first().locator('[data-agent]')).toHaveAttribute('data-agent', 'b');
});

Then('the detail drawer for T-002 opens', async ({ page }) => {
  await expect(page.locator('boardy-board [data-drawer]')).toHaveAttribute('data-drawer', 'T-002');
});

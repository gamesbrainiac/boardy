import { expect } from '@playwright/test';
import { Given, Then } from './fixtures.ts';

const HEAD = '---\nboardy: 1\ntitle: Diagnostics\n---\n\n';

Given('a board with three tasks where one has no status', async ({ board }) => {
  board.source = `${HEAD}### T-001 First\nstatus: backlog\n\n### T-002 Second\n\n### T-003 Third\nstatus: done\n`;
});

Given('source text with no frontmatter', async ({ board }) => {
  board.source = '### T-001 Orphan\nstatus: backlog\n';
});

Given('a valid board with no tasks', async ({ board }) => {
  board.source = HEAD;
});

Then(
  'a banner lists BD020 with its line and the parseable tasks are rendered',
  async ({ page }) => {
    const banner = page.locator('boardy-board boardy-diagnostics');
    // T-002 heading is on line 9 of the source.
    await expect(banner.locator('[data-code="BD020"]')).toContainText('line 9');
    for (const id of ['T-001', 'T-002', 'T-003']) {
      await expect(page.locator(`boardy-board [data-task-id="${id}"]`)).toHaveCount(1);
    }
  },
);

Then('the banner lists BD001 and an empty board is shown with no task cards', async ({ page }) => {
  await expect(page.locator('boardy-board boardy-diagnostics [data-code="BD001"]')).toBeVisible();
  await expect(page.locator('boardy-board [data-task-id]')).toHaveCount(0);
});

Then('the default columns are shown with an empty-state message', async ({ page }) => {
  await expect(page.locator('boardy-board [data-empty-state]')).toBeVisible();
  await expect(page.locator('boardy-board boardy-diagnostics [data-code]')).toHaveCount(0);
});

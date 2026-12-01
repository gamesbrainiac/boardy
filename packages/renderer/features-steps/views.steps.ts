import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const SOURCE = [
  '---',
  'boardy: 1',
  'title: Views',
  'columns:',
  '  - { id: todo, kind: backlog }',
  '---',
  '',
  '### T-001 First',
  'status: todo',
  '',
].join('\n');

interface ViewWindow {
  __harness: { mount(s: string, n?: string, a?: Record<string, string>): Promise<void> };
  __events: unknown[];
}

const tab = (page: Page, name: string) =>
  page.locator('boardy-board').getByRole('tab', { name, exact: true });

async function mount(page: Page, attrs?: Record<string, string>): Promise<void> {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, a]) => {
      const w = window as unknown as ViewWindow;
      w.__events = [];
      document.addEventListener('boardy-view-change', (e) =>
        w.__events.push((e as CustomEvent).detail),
      );
      return w.__harness.mount(s as string, undefined, a as Record<string, string> | undefined);
    },
    [SOURCE, attrs] as const,
  );
}

Given('a rendered board showing the {string} view', async ({ page }, view: string) => {
  await mount(page);
  await expect(page.locator(`boardy-board [data-view="${view}"]`)).toBeVisible();
});

Given('the host sets the attribute view="graph"', ({ board }) => {
  board.source = SOURCE;
  board.attrs = { view: 'graph' };
});

Given('the host sets the attribute view="kanban3d"', ({ board }) => {
  board.source = SOURCE;
  board.attrs = { view: 'kanban3d' };
});

When('the user activates the {string} tab', async ({ page }, name: string) => {
  await tab(page, name).click();
});

Then(
  'the {string} view is shown and a boardy-view-change event is dispatched with view {string}',
  async ({ page }, view: string, detail: string) => {
    await expect(page.locator(`boardy-board [data-view="${view}"]`)).toBeVisible();
    const events = await page.evaluate(() => (window as unknown as ViewWindow).__events);
    expect(events).toEqual([{ view: detail }]);
  },
);

Then(
  'the {string} view is shown and the {string} tab is selected',
  async ({ page }, view: string, name: string) => {
    await expect(page.locator(`boardy-board [data-view="${view}"]`)).toBeVisible();
    await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
  },
);

Then('the {string} view is shown', async ({ page }, view: string) => {
  await expect(page.locator(`boardy-board [data-view="${view}"]`)).toBeVisible();
  await expect(page.locator('boardy-board [data-view]')).toHaveCount(1);
});

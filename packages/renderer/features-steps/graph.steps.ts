import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const head =
  '---\nboardy: 1\ntitle: Graph\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: done, kind: done }\n---\n\n';
const task = (id: string, deps: string[] = [], done = false) =>
  `### ${id} Task ${id}\nstatus: ${done ? 'done' : 'todo'}\n${deps.length > 0 ? `depends: ${deps.join(', ')}\n` : ''}\n`;

interface Harness {
  __harness: { mount(s: string, n?: string, a?: Record<string, string>): Promise<void> };
}

async function mount(page: Page, source: string, errors: string[]): Promise<void> {
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s]) =>
      (window as unknown as Harness).__harness.mount(s as string, undefined, { view: 'graph' }),
    [source] as const,
  );
  await expect(page.locator('boardy-board boardy-graph [data-task-id]').first()).toBeVisible();
}

const errors: string[] = [];
const nodes = (page: Page) => page.locator('boardy-board boardy-graph [data-task-id]');
const node = (page: Page, id: string) =>
  page.locator(`boardy-board boardy-graph [data-task-id="${id}"]`);

Given('T-002 depends on T-001, and T-003 depends on T-002', ({ board }) => {
  board.source = head + task('T-001') + task('T-002', ['T-001']) + task('T-003', ['T-002']);
});

Given('chains T-001 → T-002 → T-003 and T-004 → T-005, none of them done', ({ board }) => {
  board.source =
    head +
    task('T-001') +
    task('T-002', ['T-001']) +
    task('T-003', ['T-002']) +
    task('T-004') +
    task('T-005', ['T-004']);
});

Given('chain T-001 → T-002 → T-003 where T-001 is done', ({ board }) => {
  board.source =
    head + task('T-001', [], true) + task('T-002', ['T-001']) + task('T-003', ['T-002']);
});

Given('tasks T-001 and T-002 with no dependencies, neither done', ({ board }) => {
  board.source = head + task('T-001') + task('T-002');
});

Given('T-001 depends on T-002 and T-002 depends on T-001', ({ board }) => {
  board.source = head + task('T-001', ['T-002']) + task('T-002', ['T-001']);
});

Given('the graph view with node T-003 focused', async ({ page, board }) => {
  await mount(
    page,
    head + task('T-001') + task('T-002', ['T-001']) + task('T-003', ['T-002']),
    errors,
  );
  await node(page, 'T-003').focus();
  board.source = '';
});

When('the graph view renders', async ({ page, board }) => {
  errors.length = 0;
  await mount(page, board.source, errors);
});

When('the user presses Enter', async ({ page }) => {
  await page.keyboard.press('Enter');
});

Then('T-001, T-002, and T-003 are in layers 0, 1, and 2', async ({ page }) => {
  for (const [i, id] of ['T-001', 'T-002', 'T-003'].entries())
    await expect(node(page, id)).toHaveAttribute('data-layer', String(i));
});

Then(
  'T-001, T-002, and T-003 are marked as on the critical path, and T-004 and T-005 are not',
  async ({ page }) => {
    for (const id of ['T-001', 'T-002', 'T-003'])
      await expect(node(page, id)).toHaveAttribute('data-critical', 'true');
    for (const id of ['T-004', 'T-005'])
      await expect(node(page, id)).toHaveAttribute('data-critical', 'false');
  },
);

Then('only T-002 and T-003 are marked as on the critical path', async ({ page }) => {
  const marked = await nodes(page).evaluateAll((els) =>
    els
      .filter((e) => e.getAttribute('data-critical') === 'true')
      .map((e) => e.getAttribute('data-task-id')),
  );
  expect(marked).toEqual(['T-002', 'T-003']);
});

Then('no node is marked as on the critical path', async ({ page }) => {
  await expect(page.locator('boardy-board boardy-graph [data-critical="true"]')).toHaveCount(0);
});

Then(
  'both nodes are drawn, one edge is marked as a cycle edge, and no error is thrown',
  async ({ page }) => {
    await expect(nodes(page)).toHaveCount(2);
    await expect(page.locator('boardy-board boardy-graph .edge.cycle')).toHaveCount(1);
    expect(errors).toEqual([]);
  },
);

Then('the detail drawer for T-003 opens', async ({ page }) => {
  await expect(page.locator('boardy-board [data-drawer]')).toHaveAttribute('data-drawer', 'T-003');
});

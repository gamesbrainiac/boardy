import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const cards = (page: Page) => page.locator('boardy-board [data-task-id]');
const drawer = (page: Page) => page.locator('boardy-board [data-drawer]');

const activeCardId = (page: Page) =>
  page.evaluate(
    () =>
      document
        .querySelector('boardy-board')
        ?.shadowRoot?.activeElement?.getAttribute('data-task-id') ?? null,
  );

async function mount(page: Page, source: string, attrs?: Record<string, string>): Promise<void> {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, a]) =>
      (
        window as unknown as {
          __harness: { mount(s: string, n?: string, a?: Record<string, string>): Promise<void> };
        }
      ).__harness.mount(s, '2026-11-30T21:30:00Z', a),
    [source, attrs] as const,
  );
}

Given('a board whose first column holds two cards and whose next column holds one', ({ board }) => {
  board.source = [
    '---',
    'boardy: 1',
    'title: Keys',
    'columns:',
    '  - { id: todo, kind: backlog }',
    '  - { id: doing, kind: active }',
    '---',
    '',
    '### K-001 First',
    'status: todo',
    '',
    '### K-002 Second',
    'status: todo',
    '',
    '### K-003 Third',
    'status: doing',
    '',
  ].join('\n');
});

let ids: string[] = [];
let second: string;
let nextColumnFirst: string;
let violations: string[] = [];

Given('focus on the first card of the first column', async ({ page, board }) => {
  await mount(page, board.source);
  const info = await page.evaluate(() => {
    const cols = [
      ...(document
        .querySelector('boardy-board')
        ?.shadowRoot?.querySelectorAll('[data-column-id]') ?? []),
    ];
    const idsOf = (c: Element | undefined) =>
      [...(c?.querySelectorAll('[data-task-id]') ?? [])].map(
        (e) => e.getAttribute('data-task-id') ?? '',
      );
    const filled = cols.filter((c) => c.querySelector('[data-task-id]'));
    return { first: idsOf(filled[0]), next: idsOf(filled[1]) };
  });
  ids = info.first;
  second = info.first[1] ?? '';
  nextColumnFirst = info.next[0] ?? '';
  expect(ids.length).toBeGreaterThan(1);
  await page.locator(`boardy-board [data-task-id="${ids[0]}"]`).focus();
  expect(await activeCardId(page)).toBe(ids[0]);
});

When('the user presses ArrowDown, then ArrowRight, then Enter', async ({ page }) => {
  await page.keyboard.press('ArrowDown');
  expect(await activeCardId(page)).toBe(second);
  await page.keyboard.press('ArrowRight');
});

Then(
  'focus moves to the second card, then the first card of the next column, and its drawer opens',
  async ({ page }) => {
    expect(await activeCardId(page)).toBe(nextColumnFirst);
    await page.keyboard.press('Enter');
    await expect(drawer(page)).toHaveAttribute('data-drawer', nextColumnFirst);
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toHaveCount(0);
    expect(await activeCardId(page)).toBe(nextColumnFirst);
  },
);

When(
  'the board is rendered in light and dark mode and axe runs with the drawer closed and open',
  async ({ page, board }) => {
    violations = [];
    expect(await cards(page).count()).toBeGreaterThanOrEqual(0);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await mount(page, board.source);
      for (const open of [false, true]) {
        if (open) {
          await cards(page).first().click();
          await expect(drawer(page)).toBeVisible();
        }
        const r = await new AxeBuilder({ page }).analyze();
        for (const v of r.violations) {
          if (v.impact === 'serious' || v.impact === 'critical') {
            violations.push(
              `${scheme}/${open ? 'open' : 'closed'}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`,
            );
          }
        }
      }
      // The timeline, graph and agent-lane board views get the same audit, drawer closed and open.
      const variants: [string, Record<string, string> | undefined, string][] = [
        ['timeline', { view: 'timeline' }, 'boardy-timeline [data-entry]'],
        ['graph', { view: 'graph' }, 'boardy-graph [data-task-id]'],
        ['graph-replay', { view: 'graph' }, 'boardy-graph [data-task-id]'],
        ['lanes-agent', undefined, 'boardy-board [data-task-id]'],
      ];
      for (const [name, attrs, target] of variants) {
        await mount(page, board.source, attrs);
        if (name === 'graph-replay') {
          // Audit the graph with replay active, one step in.
          await page.locator('boardy-board boardy-graph [data-replay-start]').click();
          await page.locator('boardy-board boardy-graph [data-replay="forward"]').click();
          await expect(page.locator('boardy-board boardy-graph [role="slider"]')).toBeVisible();
        }
        if (name === 'lanes-agent')
          await page.locator('boardy-board [data-lane-mode="agent"]').click();
        for (const open of [false, true]) {
          if (open) {
            await page
              .locator(
                `boardy-board ${target}`.replace('boardy-board boardy-board', 'boardy-board'),
              )
              .first()
              .click();
            await expect(drawer(page)).toBeVisible();
          }
          const r = await new AxeBuilder({ page }).analyze();
          for (const v of r.violations) {
            if (v.impact === 'serious' || v.impact === 'critical') {
              violations.push(
                `${scheme}/${name}/${open ? 'open' : 'closed'}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(' ')).join('; ')}`,
              );
            }
          }
        }
      }
    }
  },
);

Then('there are no serious or critical violations', () => {
  expect(violations).toEqual([]);
});

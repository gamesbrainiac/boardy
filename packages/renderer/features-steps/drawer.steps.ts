import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const NOW = '2026-11-30T21:45:00Z';
const TASK = 'T-001';

const doc = (taskLines: string[]) =>
  [
    '---',
    'boardy: 1',
    'title: Drawer',
    'columns:',
    '  - { id: todo, kind: backlog }',
    '  - { id: done, kind: done }',
    '---',
    '',
    `### ${TASK} Drawer task`,
    'status: todo',
    '',
    ...taskLines,
    '',
  ].join('\n');

const drawer = (page: Page) => page.locator('boardy-board [data-drawer]');

let dialogs: string[] = [];
let payloads: string[] = [];

Given(
  'a task with log entries at {string} and {string}',
  ({ board }, first: string, second: string) => {
    board.now = NOW;
    board.source = doc([
      'Log:',
      `- 2026-11-30T${first}:00Z backend-1: entry at ${first}`,
      `- 2026-11-30T${second}:00Z backend-1: entry at ${second}`,
    ]);
  },
);

Given(
  'a task body containing {string} and {string}',
  ({ board }, first: string, second: string) => {
    board.now = NOW;
    payloads = [first, second];
    board.source = doc(['Untrusted body follows.', '', first, '', second]);
  },
);

Given('a task body containing {string}', ({ board }, body: string) => {
  board.now = NOW;
  payloads = [body];
  board.source = doc([body]);
});

When('its detail drawer is opened', async ({ page, board }) => {
  dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, n]) =>
      (
        window as unknown as { __harness: { mount(s: string, n?: string): Promise<void> } }
      ).__harness.mount(s as string, n),
    [board.source, board.now ?? NOW] as const,
  );
  await page.locator(`boardy-board [data-task-id="${TASK}"]`).click();
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page)).toHaveAttribute('data-drawer', TASK);
});

Then(
  'the {string} entry is listed before the {string} entry',
  async ({ page }, newer: string, older: string) => {
    const entries = drawer(page).locator('[data-log-entry]');
    await expect(entries).toHaveCount(2);
    await expect(entries.nth(0)).toContainText(`entry at ${newer}`);
    await expect(entries.nth(1)).toContainText(`entry at ${older}`);
  },
);

Then('the markup is shown as literal text and no script executes', async ({ page }) => {
  const body = drawer(page).locator('[data-drawer-body]');
  for (const p of payloads) await expect(body).toContainText(p);
  // No element was created from the payload: only text nodes carry it.
  await expect(body.locator('script, img, iframe, object, embed')).toHaveCount(0);
  const handlers = await body.evaluate((root) =>
    [root, ...root.querySelectorAll('*')].flatMap((el) =>
      [...el.attributes].map((a) => a.name).filter((n) => n.startsWith('on')),
    ),
  );
  expect(handlers).toEqual([]);
  // Give any (wrongly) scheduled handler a chance to fire before asserting.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  expect(dialogs).toEqual([]);
  const violations = await page.evaluate(
    () => (window as unknown as { __harness: { violations: string[] } }).__harness.violations,
  );
  expect(violations).toEqual([]);
});

Then('no link with a {string} URL exists in the DOM', async ({ page }, scheme: string) => {
  await expect(drawer(page).locator('[data-drawer-body]')).toContainText('click');
  const urls = await page.evaluate(() => {
    const out: string[] = [];
    const visit = (root: Document | ShadowRoot) => {
      for (const el of root.querySelectorAll('*')) {
        for (const attr of ['href', 'src', 'action', 'formaction', 'xlink:href']) {
          const v = el.getAttribute(attr);
          if (v !== null) out.push(v);
        }
        if (el.shadowRoot) visit(el.shadowRoot);
      }
    };
    visit(document);
    return out;
  });
  // Browsers strip whitespace and C0 controls from URLs before reading the scheme.
  const normalise = (u: string) =>
    [...u]
      .filter((c) => c.charCodeAt(0) > 0x20)
      .join('')
      .toLowerCase();
  expect(urls.filter((u) => normalise(u).startsWith(scheme))).toEqual([]);
  // No anchor in the drawer at all for a disallowed scheme.
  await expect(drawer(page).locator('a')).toHaveCount(0);
});

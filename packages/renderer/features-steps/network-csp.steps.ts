import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

type Harness = { mount(s: string, n?: string): Promise<void>; violations: string[] };
const NOW = '2026-11-30T21:45:00Z';

async function openView(
  page: Page,
  source: string,
  now: string,
  attrs: Record<string, string>,
): Promise<void> {
  await page.evaluate(
    ([s, n, a]) =>
      (window as unknown as { __harness: Harness }).__harness.mount(
        s as string,
        n as string,
        a as Record<string, string>,
      ),
    [source, now, attrs] as const,
  );
  if (attrs.view === 'board') await page.locator('boardy-board [data-lane-mode="agent"]').click();
  const target = page
    .locator(
      attrs.view === 'timeline'
        ? 'boardy-board boardy-timeline [data-entry]'
        : 'boardy-board [data-task-id]',
    )
    .first();
  await expect(target).toBeVisible();
  await target.click();
  await expect(page.locator('boardy-board [data-drawer]')).toBeVisible();
}

let requests: string[] = [];
let consoleMessages: string[] = [];

Given('a task body with image and link markdown is appended', ({ board }) => {
  board.source = `${board.source.trimEnd()}\n\n### T-900 Network probe\nstatus: ${firstStatus(board.source)}\n\n![remote](https://example.invalid/pixel.png) and [a link](https://example.invalid/x)\n\n![data](data:image/png;base64,AAAA)\n`;
});

function firstStatus(source: string): string {
  return /^status:\s*(\S+)/m.exec(source)?.[1] ?? 'todo';
}

When(
  'network requests are recorded while the board renders and every drawer is opened',
  async ({ page, board }) => {
    requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto('/');
    await page.waitForSelector('html[data-harness="ready"]');
    await page.evaluate(
      ([s, n]) => (window as unknown as { __harness: Harness }).__harness.mount(s as string, n),
      [board.source, board.now ?? NOW] as const,
    );
    const ids = await page
      .locator('boardy-board [data-task-id]')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.taskId as string));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      await page.locator(`boardy-board [data-task-id="${id}"]`).first().click();
      await expect(page.locator('boardy-board [data-drawer]')).toHaveAttribute('data-drawer', id);
    }
    // The timeline, graph and agent-lane board views are exercised too.
    for (const attrs of [{ view: 'timeline' }, { view: 'graph' }, { view: 'board' }]) {
      await openView(page, board.source, board.now ?? NOW, attrs);
    }
    await page.waitForLoadState('networkidle');
  },
);

Then('only the harness page, bundle and stylesheet were requested', async ({ baseURL }) => {
  const allowed = ['/', '/boardy-renderer.css', '/boardy-renderer.iife.js', '/harness.ts'];
  const origin = new URL(baseURL as string).origin;
  const unexpected = requests.filter((u) => {
    const url = new URL(u);
    // Vite dev-server module plumbing for the harness glue script is the harness's own load.
    if (
      url.origin === origin &&
      (allowed.includes(url.pathname) ||
        url.pathname.startsWith('/@vite/') ||
        /^\/@fs\/.*\/vite\/dist\/client\//.test(url.pathname))
    )
      return false;
    return true;
  });
  expect(unexpected, `unexpected requests: ${unexpected.join(', ')}`).toEqual([]);
});

When('the board renders under the strict CSP with console capture', async ({ page, board }) => {
  consoleMessages = [];
  page.on('console', (m) => consoleMessages.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => consoleMessages.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([s, n]) => (window as unknown as { __harness: Harness }).__harness.mount(s as string, n),
    [board.source, board.now ?? NOW] as const,
  );
  const first = page.locator('boardy-board [data-task-id]').first();
  await first.click();
  for (const attrs of [{ view: 'timeline' }, { view: 'graph' }, { view: 'board' }]) {
    await openView(page, board.source, board.now ?? NOW, attrs);
  }
  await page.waitForLoadState('networkidle');
});

Then('the board is rendered', async ({ page }) => {
  await expect(page.locator('boardy-board [data-task-id]').first()).toBeVisible();
});

Then('no securitypolicyviolation event fired', async ({ page }) => {
  const v = await page.evaluate(
    () => (window as unknown as { __harness: Harness }).__harness.violations,
  );
  expect(v).toEqual([]);
});

Then('the console has no CSP errors', () => {
  const csp = consoleMessages.filter((m) => /content security policy|refused to/i.test(m));
  expect(csp).toEqual([]);
});

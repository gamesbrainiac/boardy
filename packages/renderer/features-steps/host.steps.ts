import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const HEAD = '---\nboardy: 1\ntitle: Host\ncolumns:\n  - { id: todo, kind: backlog }\n---\n';
const boardOf = (n: number) =>
  `${HEAD}\n${Array.from({ length: n }, (_, i) => `### T-00${i + 1} Task ${i + 1}\nstatus: todo\n`).join('\n')}`;

interface HostWindow {
  __harness: { mount(s: string, n?: string): Promise<void> };
  __posted: unknown[];
  boardy: { update(text: string, opts?: { uri?: string }): void };
}

async function mount(page: Page, source: string): Promise<void> {
  // Stub the VS Code API so forwarding is observable; counts acquisitions.
  await page.addInitScript(() => {
    const w = window as unknown as { __posted: unknown[]; __acquired: number };
    w.__posted = [];
    w.__acquired = 0;
    (window as unknown as { acquireVsCodeApi: () => unknown }).acquireVsCodeApi = () => {
      w.__acquired++;
      if (w.__acquired > 1) throw new Error('acquireVsCodeApi called twice');
      return { postMessage: (m: unknown) => w.__posted.push(m) };
    };
  });
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate((s) => (window as unknown as HostWindow).__harness.mount(s), source);
}

const cards = (page: Page) => page.locator('boardy-board [data-task-id]');
let before = '';

Given(
  'a page with the IIFE bundle and a rendered board with {int} tasks',
  async ({ page }, n: number) => {
    await mount(page, boardOf(n));
    await expect(cards(page)).toHaveCount(n);
    before = await page.locator('boardy-board').evaluate((el) => el.shadowRoot?.innerHTML ?? '');
  },
);

Given(
  'a page with the IIFE bundle and task T-{int} whose heading is on line {int}',
  async ({ page }, n: number, line: number) => {
    const pad = '\nPadding line.\n'.repeat(Math.max(0, line - 1 - 6) / 2 + 1).split('\n');
    const lines = HEAD.split('\n').slice(0, 6);
    while (lines.length < line - 1) lines.push(pad[lines.length % 2] ?? '');
    lines.push(`### T-00${n} Revealed`, 'status: todo', '');
    await mount(page, lines.join('\n'));
  },
);

When(
  'the host calls window.boardy.update with a board containing {int} tasks',
  async ({ page }, n: number) => {
    await page.evaluate((s) => (window as unknown as HostWindow).boardy.update(s), boardOf(n));
  },
);

When(
  /^the window receives message \{ type: "([^"]+)", text \} with a board containing (\d+) tasks$/,
  async ({ page }, type: string, count: string) => {
    const n = Number(count);
    await page.evaluate(([t, s]) => window.postMessage({ type: t, text: s }, '*'), [
      type,
      boardOf(n),
    ] as const);
  },
);

When(/^the window receives message (\{.*\})$/, async ({ page }, literal: string) => {
  // The spec's literal is JS object syntax (unquoted keys), so convert it to JSON.
  const json = literal.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":');
  await page.evaluate((m) => window.postMessage(JSON.parse(m), '*'), json);
  await page.waitForTimeout(100);
});

When('the user activates the reveal action of T-{int}', async ({ page }, n: number) => {
  await page.evaluate(() => {
    const w = window as unknown as { __events: unknown[] };
    w.__events = [];
    document.addEventListener('boardy-reveal', (e) => w.__events.push((e as CustomEvent).detail));
  });
  await page.locator(`boardy-board [data-task-id="T-00${n}"] [data-reveal]`).focus();
  await page.keyboard.press('Enter');
});

Then('{int} task cards are rendered', async ({ page }, n: number) => {
  await expect(cards(page)).toHaveCount(n);
});

Then('the rendered board is unchanged', async ({ page }) => {
  const after = await page.locator('boardy-board').evaluate((el) => el.shadowRoot?.innerHTML ?? '');
  expect(after).toBe(before);
});

Then(
  'a boardy-reveal event is dispatched with taskId {string} and line {int}',
  async ({ page }, id: string, line: number) => {
    const events = await page.evaluate(
      () => (window as unknown as { __events: unknown[] }).__events,
    );
    expect(events).toEqual([{ taskId: id, line }]);
  },
);

Then(
  'the host receives a boardy\\/reveal message with taskId {string} and line {int}',
  async ({ page }, id: string, line: number) => {
    await expect
      .poll(() => page.evaluate(() => (window as unknown as HostWindow).__posted))
      .toEqual([{ type: 'boardy/reveal', taskId: id, line }]);
  },
);

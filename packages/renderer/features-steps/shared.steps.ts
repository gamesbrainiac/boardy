import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

Given('the board fixture {string}', async ({ board, request }, name: string) => {
  const res = await request.get(`/fixtures/${name}.board.md`);
  expect(res.ok(), `fixture ${name} should exist in packages/core/corpus`).toBe(true);
  board.source = await res.text();
});

When('the board renders', async ({ page, board }) => {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([source, now, attrs]) =>
      (
        window as unknown as {
          __harness: { mount(s: string, n?: string): Promise<void> };
        }
      ).__harness.mount(source as string, now, attrs as Record<string, string> | undefined),
    [board.source, board.now, board.attrs] as const,
  );
});

Then('the card {word} shows {string}', async ({ page }, id: string, text: string) => {
  await expect(page.locator(`boardy-board [data-task-id="${id}"]`)).toContainText(text);
});

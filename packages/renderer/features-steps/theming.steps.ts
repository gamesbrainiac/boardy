import { expect, type Page } from '@playwright/test';
import { Given, Then } from './fixtures.ts';

/** Sets a custom property on the document root before any page script runs. */
async function setRootVar(page: Page, name: string, value: string): Promise<void> {
  await page.addInitScript(
    ([n, v]) => {
      const apply = () => document.documentElement.style.setProperty(n as string, v as string);
      if (document.documentElement) apply();
      else document.addEventListener('readystatechange', apply, { once: true });
    },
    [name, value] as const,
  );
}

const rgb = (hex: string): string => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};

Given('the page reports prefers-color-scheme: dark and no host variables', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
});

Given(
  /^the document defines --vscode-editor-background: (#[0-9a-fA-F]+)$/,
  async ({ page }, value: string) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await setRootVar(page, '--vscode-editor-background', value);
  },
);

Given(
  /^the host sets --boardy-accent: (#[0-9a-fA-F]+) on the document root$/,
  async ({ page }, value: string) => {
    await setRootVar(page, '--boardy-accent', value);
  },
);

Then('the dark palette is applied', async ({ page }) => {
  const bg = page.locator('boardy-board');
  await expect(bg).toHaveCSS('background-color', rgb('#1e1e1e'));
  await expect(bg).toHaveCSS('color', rgb('#d4d4d4'));
});

Then('the board background is {string}', async ({ page }, hex: string) => {
  await expect(page.locator('boardy-board')).toHaveCSS('background-color', rgb(hex));
});

Then('accent-colored elements use {string}', async ({ page }, hex: string) => {
  const badge = page
    .locator('boardy-board .badge[data-state="claimed"], boardy-board .badge[data-state="ready"]')
    .first();
  await expect(badge).toBeVisible();
  await expect(badge).toHaveCSS('color', rgb(hex));
});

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

// The dark palette's bg and fg tokens (design.md, polish-renderer-design).
Then('the dark palette is applied', async ({ page }) => {
  const bg = page.locator('boardy-board');
  await expect(bg).toHaveCSS('background-color', rgb('#14171c'));
  await expect(bg).toHaveCSS('color', rgb('#e4e7ec'));
});

Then('the board background is {string}', async ({ page }, hex: string) => {
  await expect(page.locator('boardy-board')).toHaveCSS('background-color', rgb(hex));
});

// State badges carry state colours; the accent marks the selected view tab and the focus ring.
Then('accent-colored elements use {string}', async ({ page }, hex: string) => {
  const tab = page.locator('boardy-board [role="tab"][aria-selected="true"]');
  await expect(tab).toBeVisible();
  await expect(tab).toHaveCSS('border-bottom-color', rgb(hex));
  const card = page.locator('boardy-board [data-task-id]').first();
  await card.focus();
  await expect(card).toHaveCSS('outline-color', rgb(hex));
});

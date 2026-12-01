import { expect } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const NOW = '2026-11-30T21:30:00Z';
const head = (agents: string) =>
  `---\nboardy: 1\ntitle: Roster\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\nagents:\n${agents}---\n\n`;

Given('a registry with backend-1 and a task claimed by frontend-2', ({ board }) => {
  board.now = NOW;
  board.source = `${head('  backend-1: { model: sonnet, role: api, name: Backend One }\n')}### T-001 Work\nstatus: doing\nagent: frontend-2\nlease: 2026-11-30T23:30:00Z\n`;
});

Given(
  'backend-1 holds T-003 with an expired lease and no other claims, and backend-2 holds nothing',
  ({ board }) => {
    board.now = NOW;
    board.source = `${head('  backend-1: { model: sonnet }\n  backend-2: { model: haiku }\n')}### T-003 Stuck\nstatus: doing\nagent: backend-1\nlease: 2026-11-30T20:00:00Z\n`;
  },
);

Then('the roster lists both backend-1 and frontend-2', async ({ page }) => {
  const roster = page.locator('boardy-board [data-roster]');
  await expect(roster.locator('[data-agent-id="backend-1"]')).toHaveCount(1);
  await expect(roster.locator('[data-agent-id="frontend-2"]')).toHaveCount(1);
});

Then(
  'backend-1 shows status {string} with current task T-003 and backend-2 shows {string}',
  async ({ page }, stale: string, idle: string) => {
    const one = page.locator('boardy-board [data-roster] [data-agent-id="backend-1"]');
    await expect(one.locator('[data-agent-status]')).toHaveText(stale);
    await expect(one.locator('[data-agent-tasks]')).toContainText('T-003');
    const two = page.locator('boardy-board [data-roster] [data-agent-id="backend-2"]');
    await expect(two.locator('[data-agent-status]')).toHaveText(idle);
  },
);

Given(
  'agents haiku-1 with tokens 950, sonnet-1 with tokens 12340, and opus-1 with tokens 1834221',
  ({ board }) => {
    board.now = NOW;
    board.source = `${head('  haiku-1: { model: haiku, tokens: 950 }\n  sonnet-1: { model: sonnet, tokens: 12340 }\n  opus-1: { model: opus, tokens: 1834221 }\n')}### T-001 Work\nstatus: todo\n`;
  },
);

Given('agent opus-1 with tokens 1834221', ({ board }) => {
  board.now = NOW;
  board.source = `${head('  opus-1: { model: opus, tokens: 1834221 }\n')}### T-001 Work\nstatus: todo\n`;
});

Given('agent orchestrator with no tokens field', ({ board }) => {
  board.now = NOW;
  board.source = `${head('  orchestrator: { model: opus }\n')}### T-001 Work\nstatus: todo\n`;
});

When('the roster renders', async ({ page, board }) => {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  await page.evaluate(
    ([source, now]) =>
      (
        window as unknown as { __harness: { mount(s: string, n?: string): Promise<void> } }
      ).__harness.mount(source as string, now),
    [board.source, board.now] as const,
  );
});

Then(
  'they show {string}, {string}, and {string}',
  async ({ page }, a: string, b: string, c: string) => {
    const figures = page.locator('boardy-board [data-roster] [data-agent-tokens]');
    await expect(figures).toHaveText([a, b, c]);
  },
);

Then("the opus-1 entry's accessible name includes {string}", async ({ page }, text: string) => {
  const entry = page.locator('boardy-board [data-roster]').getByRole('listitem', { name: text });
  await expect(entry).toHaveAttribute('data-agent-id', 'opus-1');
});

Then('the orchestrator entry shows no token figure', async ({ page }) => {
  const entry = page.locator('boardy-board [data-roster] [data-agent-id="orchestrator"]');
  await expect(entry).toHaveCount(1);
  await expect(entry.locator('[data-agent-tokens]')).toHaveCount(0);
  await expect(entry).not.toContainText('tokens');
});

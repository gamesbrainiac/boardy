import { Given, When } from './fixtures.ts';

Given(
  'a board whose task T-001 has lease {word}, rendered at {word} as claimed',
  async ({ page, board }, lease: string, at: string) => {
    board.source = `---\nboardy: 1\ntitle: Clock\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\n  - { id: done, kind: done }\nagents:\n  backend-1: { model: sonnet }\n---\n\n### T-001 Idle\nstatus: doing\nagent: backend-1\nlease: ${lease}\n`;
    await page.goto('/');
    await page.waitForSelector('html[data-harness="ready"]');
    await page.clock.pauseAt(new Date(at));
    // No `now` is passed, so the component must read the (fake) clock itself.
    await page.evaluate(
      (s) =>
        (window as unknown as { __harness: { mount(s: string): Promise<void> } }).__harness.mount(
          s,
        ),
      board.source,
    );
  },
);

When('the clock advances {int} seconds with no new input', async ({ page }, seconds: number) => {
  await page.clock.runFor(seconds * 1000);
});

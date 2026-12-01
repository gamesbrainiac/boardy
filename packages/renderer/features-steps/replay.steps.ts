import { expect, type Page } from '@playwright/test';
import { Given, Then, When } from './fixtures.ts';

const HEAD =
  '---\nboardy: 1\ntitle: Replay\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\n  - { id: done, kind: done }\n---\n\n';
const day = '2026-11-30';

/** One task section; `log` pairs are [time, message]. */
const task = (id: string, status: string, log: [string, string][] = [], deps: string[] = []) =>
  `### ${id} Task ${id}\nstatus: ${status}\n${deps.length > 0 ? `depends: ${deps.join(', ')}\n` : ''}${
    log.length > 0 ? `\nLog:\n${log.map(([t, m]) => `- ${day}T${t}Z a: ${m}`).join('\n')}\n` : ''
  }\n`;

const claimDone = (id: string, start: number, deps: string[] = []) =>
  task(
    id,
    'done',
    [
      [`${String(start).padStart(2, '0')}:00:00`, 'claimed'],
      [`${String(start).padStart(2, '0')}:30:00`, 'done'],
    ],
    deps,
  );

/** n/2 tasks, each claimed then done, so there are n events in a fixed order. */
const events = (n: number) =>
  HEAD + Array.from({ length: n / 2 }, (_, i) => claimDone(`T-00${i + 1}`, 10 + i)).join('');

async function mount(page: Page, src: string): Promise<void> {
  await page.goto('/');
  await page.waitForSelector('html[data-harness="ready"]');
  // Pause the fake clock so playback only advances when a step asks it to.
  await page.clock.pauseAt(new Date('2026-01-02T00:00:00Z'));
  await page.evaluate(
    (s) =>
      (
        window as unknown as {
          __harness: { mount(s: string, n?: string, a?: Record<string, string>): Promise<void> };
        }
      ).__harness.mount(s, '2026-11-30T21:30:00Z', { view: 'graph' }),
    src,
  );
  await expect(graph(page).locator('[data-task-id]').first()).toBeVisible();
}

const graph = (page: Page) => page.locator('boardy-board boardy-graph');
const node = (page: Page, id: string) => graph(page).locator(`[data-task-id="${id}"]`);
const readout = (page: Page) => graph(page).locator('[data-replay-readout]');
const button = (page: Page, name: string) => graph(page).getByRole('button', { name, exact: true });
const control = (page: Page, which: string) => graph(page).locator(`[data-replay="${which}"]`);
const enter = async (page: Page) => {
  await button(page, 'Replay').click();
  await expect(control(page, 'forward')).toBeVisible();
};
const forward = async (page: Page, n: number) => {
  for (let i = 0; i < n; i++) await control(page, 'forward').click();
};

Given(
  'T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`, and T-002 done with no Log section',
  async ({ page }) => {
    await mount(
      page,
      HEAD +
        task('T-001', 'done', [
          ['21:00:00', 'claimed'],
          ['22:00:00', 'done'],
        ]) +
        task('T-002', 'done'),
    );
  },
);

Given('replay mode at its first step', async ({ page }) => {
  await mount(page, events(2));
  await enter(page);
});

Given(
  'replay mode for T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`',
  async ({ page }) => {
    await mount(
      page,
      HEAD +
        task('T-001', 'done', [
          ['21:00:00', 'claimed'],
          ['22:00:00', 'done'],
        ]),
    );
    await enter(page);
  },
);

Given('replay mode at the step after T-001 is done', async ({ page }) => {
  await mount(page, events(2));
  await enter(page);
  await forward(page, 2);
  await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'done');
});

Given(
  'chain T-001 → T-002 → T-003 where each task has a `claimed` then `done` history in that order',
  async ({ page }) => {
    await mount(
      page,
      HEAD +
        claimDone('T-001', 10) +
        claimDone('T-002', 12, ['T-001']) +
        claimDone('T-003', 14, ['T-002']),
    );
    await enter(page);
  },
);

Given('replay mode at step 0 of a history with 10 events and speed 2×', async ({ page }) => {
  await mount(page, events(10));
  await enter(page);
  await graph(page).getByRole('radio', { name: '2×' }).click();
});

Given('replay mode with 2 events, playing at 4×', async ({ page }) => {
  await mount(page, events(2));
  await enter(page);
  await graph(page).getByRole('radio', { name: '4×' }).click();
  await control(page, 'play').click();
  await expect(control(page, 'play')).toHaveAttribute('aria-label', 'Pause');
});

Given(
  'replay mode at the step where T-001 is claimed by `a`, while T-001 is done on the live board',
  async ({ page }) => {
    await mount(page, events(2));
    await enter(page);
    await forward(page, 1);
  },
);

When('the header renders', async ({ page }) => {
  await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'claimed');
});

Then(
  'the header counts show 1 claimed and 0 done for T-001\'s state, and the header is labelled "Replaying"',
  async ({ page }) => {
    const n = (s: string) => page.locator(`boardy-board [data-counts] [data-state="${s}"] .n`);
    await expect(n('claimed')).toHaveText('1');
    await expect(n('done')).toHaveText('0');
    await expect(page.locator('boardy-board [data-replaying]')).toHaveText('Replaying');
  },
);

Given('replay mode with 10 events', async ({ page }) => {
  await mount(page, events(10));
  await enter(page);
});

Given('replay mode with focus on the replay controls', async ({ page }) => {
  await mount(page, events(10));
  await enter(page);
  await control(page, 'play').focus();
});

Given('the page reports `prefers-reduced-motion: reduce`', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(page, events(2));
  await enter(page);
});

When('the user activates "Replay" in the graph view', async ({ page }) => {
  await enter(page);
});

When('the user activates "Exit replay"', async ({ page }) => {
  await button(page, 'Exit replay').click();
});

When('the user steps forward once', async ({ page }) => {
  await forward(page, 1);
});

When('the user steps back once', async ({ page }) => {
  await control(page, 'back').click();
});

When('replay reaches the step where T-001 is done', async ({ page }) => {
  await forward(page, 2);
  await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'done');
});

When('the user plays and {int} ms elapse', async ({ page }, ms: number) => {
  await control(page, 'play').click();
  await page.clock.runFor(ms);
});

When('{int} ms elapse', async ({ page }, ms: number) => {
  await page.clock.runFor(ms);
});

When('the user moves the scrubber to step {int}', async ({ page }, step: number) => {
  const box = await graph(page).locator('[role="slider"]').boundingBox();
  if (!box) throw new Error('no scrubber');
  await page.mouse.click(box.x + (box.width * step) / 10, box.y + box.height / 2);
});

When('the user presses Space and then ArrowRight', async ({ page }) => {
  await page.keyboard.press('Space');
  await expect(control(page, 'play')).toHaveAttribute('aria-label', 'Pause');
  await page.keyboard.press('ArrowRight');
});

When("a replay step changes a node's state", async ({ page }) => {
  await forward(page, 1);
});

Then(
  'T-001 is shown as not started and T-002 is shown as done with the label "finished before history began"',
  async ({ page }) => {
    await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'not-started');
    await expect(node(page, 'T-002')).toHaveAttribute('data-state', 'done');
    await expect(node(page, 'T-002')).toContainText('finished before history began');
    await expect(node(page, 'T-002')).toHaveAttribute(
      'aria-label',
      /finished before history began/,
    );
    await expect(node(page, 'T-001')).not.toContainText('finished before history began');
  },
);

Then(
  'the graph shows the live states again and the replay controls are hidden',
  async ({ page }) => {
    await expect(graph(page).locator('[data-replay-toolbar]')).toHaveCount(0);
    await expect(button(page, 'Replay')).toBeVisible();
    await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'done');
    await expect(page.locator('boardy-board [data-counts] [data-state="done"] .n')).toHaveText('1');
    await expect(page.locator('boardy-board [data-replaying]')).toHaveCount(0);
  },
);

Then(
  'T-001 is shown as claimed by `a` and the readout shows 2026-11-30T21:00:00Z and "T-001 claimed by a"',
  async ({ page }) => {
    await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'claimed');
    await expect(node(page, 'T-001')).toHaveAttribute('data-agent', 'a');
    await expect(readout(page).locator('time')).toHaveAttribute('datetime', '2026-11-30T21:00:00Z');
    await expect(readout(page)).toContainText('30 Nov 2026, 21:00 UTC');
    await expect(readout(page)).toContainText('T-001 claimed by a');
  },
);

Then('T-001 is shown as claimed again', async ({ page }) => {
  await expect(node(page, 'T-001')).toHaveAttribute('data-state', 'claimed');
});

Then('the readout shows step 3', async ({ page }) => {
  await expect(readout(page)).toContainText('Step 3 of 10');
});

Then('the replay is paused at step 2', async ({ page }) => {
  await expect(readout(page)).toContainText('Step 2 of 2');
  await expect(control(page, 'play')).toHaveAttribute('aria-label', 'Play');
});

Then('the readout shows step 7 and the graph shows the state after 7 events', async ({ page }) => {
  await expect(readout(page)).toContainText('Step 7 of 10');
  await expect(graph(page).locator('[role="slider"]')).toHaveAttribute('aria-valuenow', '7');
  await expect(node(page, 'T-003')).toHaveAttribute('data-state', 'done');
  await expect(node(page, 'T-004')).toHaveAttribute('data-state', 'claimed');
  await expect(node(page, 'T-005')).toHaveAttribute('data-state', 'not-started');
});

Then('playback starts, and the ArrowRight press advances one step', async ({ page }) => {
  await expect(readout(page)).toContainText('Step 1 of 10');
});

Then('the node has no CSS transition duration', async ({ page }) => {
  for (const part of ['.box', '.rail', '.face']) {
    const duration = await node(page, 'T-001')
      .locator(part)
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(duration.split(',').every((d) => parseFloat(d) === 0)).toBe(true);
  }
});

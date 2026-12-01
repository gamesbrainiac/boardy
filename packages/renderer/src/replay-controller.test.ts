import { type Board, history, parse } from '@boardy/core';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REPLAY_STEP_MS, ReplayController, type ReplayTimer } from './replay-controller.js';
import { stateAt } from './replay-model.js';

function host() {
  return {
    requestUpdate: vi.fn(),
    addController: vi.fn(),
    removeController: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

/** One task per id, `count` alternating claimed/done events spread across tasks. */
function boardWith(count: number): Board {
  const lines: string[] = [];
  for (let i = 0; i < count; i++) {
    const ts = `2026-11-30T21:${String(i).padStart(2, '0')}:00Z`;
    lines.push(`### T-${i} t\nstatus: active\n\nLog:\n- ${ts} a: claimed\n`);
  }
  return parse(`---\nboardy: 1\n---\n\n${lines.join('\n')}`);
}

const make = (count: number, timer?: ReplayTimer) => {
  const h = host();
  const c = new ReplayController(h, history(boardWith(count)), timer);
  return { h, c };
};

describe('ReplayController timing', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('registers with its host and paces 600/300/150 ms', () => {
    const { h, c } = make(1);
    expect(h.addController).toHaveBeenCalledWith(c);
    expect(REPLAY_STEP_MS).toEqual({ 1: 600, 2: 300, 4: 150 });
  });

  it('Play advances at speed: at 2x, 900 ms reaches step 3', () => {
    const { c } = make(10);
    c.enter();
    c.setSpeed(2);
    c.play();
    vi.advanceTimersByTime(900);
    expect(c.step).toBe(3);
    expect(c.playing).toBe(true);
  });

  it('Play stops at the end: 2 events at 4x, 1000 ms pauses at step 2', () => {
    const { c, h } = make(2);
    c.enter();
    c.setSpeed(4);
    c.play();
    vi.advanceTimersByTime(1000);
    expect(c.step).toBe(2);
    expect(c.playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(h.requestUpdate).toHaveBeenCalled();
  });

  it('changing speed while playing reschedules the timer', () => {
    const { c } = make(10);
    c.enter();
    c.play();
    vi.advanceTimersByTime(600);
    expect(c.step).toBe(1);
    c.setSpeed(4);
    vi.advanceTimersByTime(300);
    expect(c.step).toBe(3);
    expect(vi.getTimerCount()).toBe(1);
    expect(c.speed).toBe(4);
  });

  it('play at the end restarts from step 0; toggle pauses and resumes', () => {
    const { c } = make(3);
    c.enter();
    c.seek(3);
    c.play();
    expect(c.step).toBe(0);
    expect(c.playing).toBe(true);
    c.toggle();
    expect(c.playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    c.toggle();
    expect(c.playing).toBe(true);
    c.play();
    expect(vi.getTimerCount()).toBe(1);
  });

  it('pauses on host disconnect and on exit; ignores play while inactive', () => {
    const { c } = make(3);
    c.play();
    expect(c.playing).toBe(false);
    c.enter();
    c.play();
    c.hostDisconnected();
    expect(c.playing).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    c.play();
    c.stepForward();
    c.exit();
    expect(c.active).toBe(false);
    expect(c.playing).toBe(false);
    expect(c.step).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('manual stepping pauses playback', () => {
    const { c } = make(3);
    c.enter();
    c.play();
    c.stepForward();
    expect(c.playing).toBe(false);
    expect(c.step).toBe(1);
  });

  it('uses an injected timer', () => {
    const calls: number[] = [];
    let tick: (() => void) | undefined;
    const timer: ReplayTimer = {
      setInterval: (fn, ms) => {
        tick = fn;
        calls.push(ms);
        return 7;
      },
      clearInterval: vi.fn(),
    };
    const { c } = make(2, timer);
    c.enter();
    c.play();
    tick?.();
    tick?.();
    expect(calls).toEqual([600]);
    expect(c.step).toBe(2);
    expect(timer.clearInterval).toHaveBeenCalledWith(7);
  });
});

describe('ReplayController stepping', () => {
  it('enter starts at step 0 with no current event; readout follows the step', () => {
    const b = parse(
      '---\nboardy: 1\n---\n\n### T-001 t\nstatus: done\n\nLog:\n- 2026-11-30T21:00:00Z a: claimed\n- 2026-11-30T22:00:00Z a: done\n',
    );
    const c = new ReplayController(host(), history(b));
    c.enter();
    expect(c.active).toBe(true);
    expect([c.step, c.total, c.event, c.description]).toEqual([0, 2, undefined, '']);
    c.stepForward();
    expect(c.event?.timestamp).toBe('2026-11-30T21:00:00Z');
    expect(c.description).toBe('T-001 claimed by a');
    c.stepForward();
    c.stepForward();
    expect(c.step).toBe(2);
    c.stepBack();
    c.stepBack();
    c.stepBack();
    expect(c.step).toBe(0);
    c.seek(1.6);
    expect(c.step).toBe(2);
    c.seek(-4);
    expect(c.step).toBe(0);
  });

  it('stepping is ignored while inactive', () => {
    const { c } = make(3);
    c.stepForward();
    c.seek(2);
    c.toggle();
    expect([c.step, c.playing]).toEqual([0, false]);
  });

  it('updateHistory clamps the step and stays in replay mode', () => {
    const { c, h } = make(5);
    c.enter();
    c.seek(5);
    c.updateHistory(history(boardWith(3)));
    expect([c.active, c.step, c.total]).toEqual([true, 3, 3]);
    c.updateHistory(history(boardWith(8)));
    expect([c.active, c.step, c.total]).toEqual([true, 3, 8]);
    expect(c.history.events).toHaveLength(8);
    expect(h.requestUpdate).toHaveBeenCalled();
  });

  it('updateHistory while playing to a shorter history pauses at the new end', () => {
    vi.useFakeTimers();
    try {
      const { c } = make(5);
      c.enter();
      c.play();
      c.updateHistory(history(boardWith(0)));
      expect([c.step, c.total, c.playing]).toEqual([0, 0, false]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('ReplayController properties', () => {
  // Random boards: up to 4 tasks, each with up to 5 transition messages.
  const message = fc.constantFrom(
    'claimed',
    'done',
    'sent to review',
    'released',
    'added by a',
    'moved to doing',
    'moved to done',
  );
  const boardArb = fc
    .array(fc.array(fc.tuple(message, fc.integer({ min: 0, max: 59 })), { maxLength: 5 }), {
      minLength: 1,
      maxLength: 4,
    })
    .map((tasks) =>
      parse(
        `---\nboardy: 1\n---\n\n${tasks
          .map(
            (log, i) =>
              `### T-${i} t\nstatus: backlog\n${
                log.length
                  ? `\nLog:\n${log
                      .map(([m, s]) => `- 2026-11-30T21:00:${String(s).padStart(2, '0')}Z a: ${m}`)
                      .join('\n')}\n`
                  : ''
              }`,
          )
          .join('\n')}`,
      ),
    );

  it('stepForward then stepBack returns identical states', () => {
    fc.assert(
      fc.property(boardArb, fc.nat(30), (b, start) => {
        const hist = history(b);
        const c = new ReplayController(host(), hist);
        c.enter();
        c.seek(Math.min(start, Math.max(hist.events.length - 1, 0)));
        const before = c.step;
        const states = stateAt(b, hist, c.step);
        c.stepForward();
        c.stepBack();
        expect(c.step).toBe(before);
        expect(stateAt(b, hist, c.step)).toEqual(states);
      }),
    );
  });

  it('seek(k) equals k stepForward calls', () => {
    fc.assert(
      fc.property(boardArb, fc.nat(30), (b, k) => {
        const hist = history(b);
        const a = new ReplayController(host(), hist);
        const s = new ReplayController(host(), hist);
        a.enter();
        s.enter();
        a.seek(k);
        for (let i = 0; i < k; i++) s.stepForward();
        expect(a.step).toBe(s.step);
        expect(stateAt(b, hist, a.step)).toEqual(stateAt(b, hist, s.step));
      }),
    );
  });
});

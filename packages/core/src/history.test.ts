import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { history } from './history.js';

function run(tasks: string) {
  return history(parse(`---\nboardy: 1\ntitle: T\n---\n\n${tasks}`));
}

function one(messages: string[], ts = '2026-11-30T21:00:00Z') {
  const log = messages.map((m) => `- ${ts} a: ${m}`).join('\n');
  return run(`### T-1 x\nstatus: active\n\nLog:\n${log}\n`);
}

describe('history vocabulary', () => {
  it('maps every transition message', () => {
    const { events } = one([
      'added by bob',
      'claimed',
      'claimed (reclaimed from bob)',
      'sent to review',
      'done',
      'moved to qa',
      'released',
    ]);
    expect(events.map((e) => e.kind)).toEqual([
      'added',
      'claimed',
      'claimed',
      'review',
      'done',
      'move',
      'released',
    ]);
    expect(events[5]?.column).toBe('qa');
    expect(events[0]?.column).toBeUndefined();
  });

  it.each([
    'Done',
    'done!',
    'DONE',
    'Claimed',
    'moved to',
    'moved to ',
    'moved to a b',
    'claimed (reclaimed from )',
    'claimed (reclaimed from a b)',
    'added by',
    'added by ',
    'sent to review.',
    'released early',
    'heartbeat',
    'red: tests fail',
  ])('treats %j as narration', (m) => {
    const r = one([m]);
    expect(r.events).toEqual([]);
    expect(r.unknown.has('T-1')).toBe(true);
  });
});

describe('history ordering', () => {
  it('orders by timestamp, then log line, then task order', () => {
    const r = run(
      [
        '### T-1 a\nstatus: active\n\nLog:\n- 2026-11-30T21:00:00Z a: claimed\n- 2026-11-30T21:00:00Z a: sent to review\n',
        '### T-2 b\nstatus: active\n\nLog:\n- 2026-11-30T21:00:00Z a: claimed\n- 2026-11-30T20:00:00Z a: added by a\n',
      ].join('\n'),
    );
    expect(r.events.map((e) => `${e.taskId}:${e.kind}`)).toEqual([
      'T-2:added',
      'T-1:claimed',
      'T-1:review',
      'T-2:claimed',
    ]);
  });

  it('reports tasks without events as unknown', () => {
    const r = run('### T-3 c\nstatus: done\n');
    expect(r.events).toEqual([]);
    expect([...r.unknown]).toEqual(['T-3']);
  });

  describe('equal timestamps follow dependencies', () => {
    const TS = '2026-11-30T23:00:00Z';
    const t = (id: string, depends: string[]) =>
      `### ${id} x\nstatus: active\n${depends.length ? `depends: ${depends.join(', ')}\n` : ''}\nLog:\n- ${TS} a: done\n`;
    const order = (...tasks: string[]) => run(tasks.join('\n')).events.map((e) => e.taskId);

    it('orders a chain dependency-first', () => {
      expect(order(t('T-3', ['T-2']), t('T-2', ['T-1']), t('T-1', []))).toEqual([
        'T-1',
        'T-2',
        'T-3',
      ]);
    });

    it('orders a diamond', () => {
      expect(
        order(t('T-4', ['T-2', 'T-3']), t('T-3', ['T-1']), t('T-2', ['T-1']), t('T-1', [])),
      ).toEqual(['T-1', 'T-3', 'T-2', 'T-4']);
    });

    it('ignores cycle edges and unknown ids deterministically', () => {
      expect(order(t('T-1', ['T-2', 'T-9']), t('T-2', ['T-1']), t('T-3', []))).toEqual([
        'T-1',
        'T-2',
        'T-3',
      ]);
      expect(order(t('T-3', ['T-1']), t('T-1', ['T-2']), t('T-2', ['T-1']))).toEqual([
        'T-1',
        'T-3',
        'T-2',
      ]);
    });

    it('keeps file order for independent tasks', () => {
      expect(order(t('T-2', []), t('T-1', []), t('T-3', []))).toEqual(['T-2', 'T-1', 'T-3']);
    });

    it('does not reorder different timestamps', () => {
      const r = run(
        '### T-2 b\nstatus: active\ndepends: T-1\n\nLog:\n- 2026-11-30T20:00:00Z a: done\n\n### T-1 a\nstatus: active\n\nLog:\n- 2026-11-30T21:00:00Z a: done\n',
      );
      expect(r.events.map((e) => e.taskId)).toEqual(['T-2', 'T-1']);
    });
  });
});

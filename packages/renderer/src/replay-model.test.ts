import { type Board, derive, history, parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { type GraphNode, layoutGraph } from './graph-layout.js';
import { describeEvent, replayLayout, stateAt } from './replay-model.js';

const NOW = new Date('2026-11-30T23:00:00Z');
const HEAD =
  '---\nboardy: 1\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: next, kind: ready }\n  - { id: doing, kind: active }\n  - { id: qa, kind: review }\n  - { id: done, kind: done }\n  - { id: dropped, kind: cancelled }\n---\n\n';

interface Spec {
  id: string;
  status?: string;
  depends?: string[];
  log?: string[];
}
const board = (tasks: Spec[]): Board =>
  parse(
    HEAD +
      tasks
        .map(
          (t) =>
            `### ${t.id} title\nstatus: ${t.status ?? 'todo'}\n${
              t.depends ? `depends: ${t.depends.join(', ')}\n` : ''
            }${t.log ? `\nLog:\n${t.log.map((l) => `- ${l}`).join('\n')}\n` : ''}`,
        )
        .join('\n'),
  );

const at = (b: Board, step: number) => stateAt(b, history(b), step);

describe('stateAt', () => {
  const b = board([
    {
      id: 'T-001',
      status: 'done',
      log: ['2026-11-30T21:00:00Z a: claimed', '2026-11-30T22:00:00Z a: done'],
    },
    { id: 'T-002', status: 'done' },
  ]);

  it('Replay starts before history: known tasks not started, unknown tasks done before history', () => {
    const s = at(b, 0);
    expect(s.get('T-001')).toEqual({ state: 'not-started', beforeHistory: false });
    expect(s.get('T-002')).toEqual({ state: 'done', beforeHistory: true });
  });

  it('Stepping applies transitions: claimed by a after one step', () => {
    expect(at(b, 1).get('T-001')).toEqual({ state: 'claimed', agent: 'a', beforeHistory: false });
    expect(at(b, 2).get('T-001')).toEqual({ state: 'done', beforeHistory: false });
    expect(at(b, 2).get('T-002')).toEqual({ state: 'done', beforeHistory: true });
  });

  it('Step back undoes one event', () => {
    expect(at(b, 2 - 1)).toEqual(at(b, 1));
    expect(at(b, 1).get('T-001')?.state).toBe('claimed');
  });

  it('clamps the step to [0, events]', () => {
    expect(at(b, -3)).toEqual(at(b, 0));
    expect(at(b, 99)).toEqual(at(b, 2));
  });

  it('maps every event kind, resolving move targets by column kind', () => {
    const log = (m: string, i: number) => `2026-11-30T21:0${i}:00Z bob: ${m}`;
    const seq = [
      'added by bob',
      'claimed',
      'sent to review',
      'released',
      'moved to doing',
      'moved to qa',
      'moved to todo',
      'moved to next',
      'moved to nowhere',
      'moved to dropped',
    ];
    const bb = board([{ id: 'T-1', log: seq.map(log) }]);
    const states = seq.map((_, i) => at(bb, i + 1).get('T-1'));
    expect(states).toEqual([
      { state: 'idle', beforeHistory: false },
      { state: 'claimed', agent: 'bob', beforeHistory: false },
      { state: 'review', agent: 'bob', beforeHistory: false },
      { state: 'ready', beforeHistory: false },
      { state: 'claimed', agent: 'bob', beforeHistory: false },
      { state: 'review', agent: 'bob', beforeHistory: false },
      { state: 'ready', beforeHistory: false },
      { state: 'ready', beforeHistory: false },
      { state: 'idle', beforeHistory: false },
      { state: 'done', beforeHistory: false },
    ]);
  });

  it('a move to a done-kind column is done; first duplicate id wins', () => {
    const bb = board([
      { id: 'T-1', log: ['2026-11-30T21:00:00Z a: moved to done'] },
      { id: 'T-1' },
    ]);
    expect(at(bb, 1).get('T-1')).toEqual({ state: 'done', beforeHistory: false });
    expect(at(bb, 1).size).toBe(1);
  });
});

describe('describeEvent', () => {
  it.each([
    ['claimed', 'T-001 claimed by a'],
    ['sent to review', 'T-001 sent to review by a'],
    ['done', 'T-001 done by a'],
    ['released', 'T-001 released by a'],
    ['added by a', 'T-001 added by a'],
    ['moved to qa', 'T-001 moved to qa by a'],
  ])('%s → %s', (message, text) => {
    const bb = board([{ id: 'T-001', log: [`2026-11-30T21:00:00Z a: ${message}`] }]);
    const event = history(bb).events[0];
    if (!event) throw new Error('no event');
    expect(describeEvent(event)).toBe(text);
  });
});

describe('replayLayout', () => {
  const chain = board(
    ['T-001', 'T-002', 'T-003'].map((id, i) => ({
      id,
      status: 'done',
      ...(i > 0 ? { depends: [`T-00${i}`] } : {}),
      log: [`2026-11-30T2${i * 2}:00:00Z a: claimed`, `2026-11-30T2${i * 2 + 1}:00:00Z a: done`],
    })),
  );
  const hist = history(chain);
  const base = layoutGraph(chain, derive(chain, NOW));
  const critical = (step: number) =>
    replayLayout(chain, hist, step, base)
      .nodes.filter((n) => n.critical)
      .map((n) => n.id)
      .sort();

  it('Critical path follows replay: once T-001 is done only T-002 and T-003 are critical', () => {
    expect(base.nodes.some((n) => n.critical)).toBe(false);
    expect(critical(0)).toEqual(['T-001', 'T-002', 'T-003']);
    expect(critical(1)).toEqual(['T-001', 'T-002', 'T-003']);
    expect(critical(2)).toEqual(['T-002', 'T-003']);
    expect(critical(4)).toEqual([]);
    expect(critical(6)).toEqual([]);
  });

  it('keeps node positions fixed to the live layout at every step', () => {
    for (let step = 0; step <= hist.events.length; step++) {
      const g = replayLayout(chain, hist, step, base);
      expect(g.nodes.map((n) => [n.id, n.x, n.y, n.layer, n.order])).toEqual(
        base.nodes.map((n) => [n.id, n.x, n.y, n.layer, n.order]),
      );
      expect(g.edges).toBe(base.edges);
      expect([g.width, g.height]).toEqual([base.width, base.height]);
    }
  });

  it('carries replay state, agent and before-history flag onto nodes', () => {
    const bb = board([
      { id: 'T-001', log: ['2026-11-30T21:00:00Z a: claimed'] },
      { id: 'T-002', status: 'done' },
    ]);
    const g = replayLayout(bb, history(bb), 1, layoutGraph(bb, derive(bb, NOW)));
    expect(g.nodes.find((n) => n.id === 'T-001')).toMatchObject({
      state: 'claimed',
      agent: 'a',
      beforeHistory: false,
    });
    expect(g.nodes.find((n) => n.id === 'T-002')).toMatchObject({
      state: 'done',
      beforeHistory: true,
    });
  });

  it('nodes missing from the replay map default to not started', () => {
    const bb = board([{ id: 'T-001' }]);
    const base1 = layoutGraph(bb, derive(bb, NOW));
    const stale = {
      ...base1,
      nodes: [...base1.nodes, { ...(base1.nodes[0] as GraphNode), id: 'X' }],
    };
    const g = replayLayout(bb, history(bb), 0, stale);
    expect(g.nodes.find((n) => n.id === 'X')).toMatchObject({
      state: 'not-started',
      beforeHistory: false,
      critical: false,
    });
  });
});

import { derive, parse } from '@boardy/core';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  GRAPH_COL_WIDTH,
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  GRAPH_PADDING,
  GRAPH_ROW_HEIGHT,
  type GraphLayout,
  layoutGraph,
} from './graph-layout.js';

const NOW = new Date('2026-11-30T21:30:00Z');
const HEAD =
  '---\nboardy: 1\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\n  - { id: done, kind: done }\n  - { id: dropped, kind: cancelled }\n---\n\n';

interface Spec {
  id: string;
  status?: string;
  depends?: string[];
}
const boardText = (tasks: Spec[]) =>
  HEAD +
  tasks
    .map(
      (t) =>
        `### ${t.id} title\nstatus: ${t.status ?? 'todo'}\n${
          t.depends && t.depends.length > 0 ? `depends: ${t.depends.join(', ')}\n` : ''
        }`,
    )
    .join('\n');
const layout = (tasks: Spec[]): GraphLayout => {
  const board = parse(boardText(tasks));
  return layoutGraph(board, derive(board, NOW));
};
const node = (g: GraphLayout, id: string) => {
  const n = g.nodes.find((x) => x.id === id);
  if (!n) throw new Error(`no node ${id}`);
  return n;
};
const critical = (g: GraphLayout) =>
  g.nodes
    .filter((n) => n.critical)
    .map((n) => n.id)
    .sort();

describe('layoutGraph', () => {
  it('layers a chain 0/1/2 with edges from dependency to dependent', () => {
    const g = layout([
      { id: 'T-001' },
      { id: 'T-002', depends: ['T-001'] },
      { id: 'T-003', depends: ['T-002'] },
    ]);
    expect(['T-001', 'T-002', 'T-003'].map((id) => node(g, id).layer)).toEqual([0, 1, 2]);
    expect(g.edges).toEqual([
      { from: 'T-001', to: 'T-002', cycle: false },
      { from: 'T-002', to: 'T-003', cycle: false },
    ]);
  });

  it('places nodes on the exported grid and sizes the canvas', () => {
    const g = layout([{ id: 'T-001' }, { id: 'T-002' }, { id: 'T-003', depends: ['T-001'] }]);
    expect(node(g, 'T-001')).toMatchObject({ order: 0, x: GRAPH_PADDING, y: GRAPH_PADDING });
    expect(node(g, 'T-002')).toMatchObject({
      order: 1,
      x: GRAPH_PADDING,
      y: GRAPH_PADDING + GRAPH_ROW_HEIGHT,
    });
    expect(node(g, 'T-003')).toMatchObject({ layer: 1, x: GRAPH_PADDING + GRAPH_COL_WIDTH });
    expect(g.width).toBe(2 * GRAPH_PADDING + GRAPH_COL_WIDTH + GRAPH_NODE_WIDTH);
    expect(g.height).toBe(2 * GRAPH_PADDING + GRAPH_ROW_HEIGHT + GRAPH_NODE_HEIGHT);
    expect(g.nodes.map((n) => n.id)).toEqual(['T-001', 'T-002', 'T-003']);
  });

  it('carries derived state onto nodes', () => {
    const g = layout([
      { id: 'T-001', status: 'done' },
      { id: 'T-002', depends: ['T-001'] },
    ]);
    expect(node(g, 'T-001').state).toBe('done');
    expect(node(g, 'T-002').state).toBe('ready');
  });

  it('marks the longest not-done chain as critical', () => {
    const g = layout([
      { id: 'T-001' },
      { id: 'T-002', depends: ['T-001'] },
      { id: 'T-003', depends: ['T-002'] },
      { id: 'T-004' },
      { id: 'T-005', depends: ['T-004'] },
    ]);
    expect(critical(g)).toEqual(['T-001', 'T-002', 'T-003']);
  });

  it('lets done and cancelled tasks break the critical path', () => {
    const g = layout([
      { id: 'T-001', status: 'done' },
      { id: 'T-002', depends: ['T-001'] },
      { id: 'T-003', depends: ['T-002'] },
    ]);
    expect(critical(g)).toEqual(['T-002', 'T-003']);
    const c = layout([
      { id: 'T-001', status: 'dropped' },
      { id: 'T-002', depends: ['T-001'] },
      { id: 'T-003', depends: ['T-002'] },
    ]);
    expect(critical(c)).toEqual(['T-002', 'T-003']);
  });

  it('breaks critical-path ties by file order of the first node', () => {
    const g = layout([
      { id: 'T-004' },
      { id: 'T-001' },
      { id: 'T-005', depends: ['T-004'] },
      { id: 'T-002', depends: ['T-001'] },
    ]);
    expect(critical(g)).toEqual(['T-004', 'T-005']);
  });

  it('draws a two-node cycle with exactly one cycle edge and no throw', () => {
    const g = layout([
      { id: 'T-001', depends: ['T-002'] },
      { id: 'T-002', depends: ['T-001'] },
    ]);
    expect(g.nodes.map((n) => n.id).sort()).toEqual(['T-001', 'T-002']);
    expect(g.edges).toHaveLength(2);
    expect(g.edges.filter((e) => e.cycle)).toEqual([{ from: 'T-002', to: 'T-001', cycle: true }]);
    expect(node(g, 'T-001').layer).toBe(0);
    expect(node(g, 'T-002').layer).toBe(1);
  });

  it('treats a self-dependency as a cycle edge', () => {
    const g = layout([{ id: 'T-001', depends: ['T-001'] }]);
    expect(g.edges).toEqual([{ from: 'T-001', to: 'T-001', cycle: true }]);
    expect(node(g, 'T-001')).toMatchObject({ layer: 0, critical: false });
  });

  it('omits edges to unknown ids and duplicate edges', () => {
    const g = layout([{ id: 'T-001' }, { id: 'T-002', depends: ['T-999', 'T-001', 'T-001'] }]);
    expect(g.edges).toEqual([{ from: 'T-001', to: 'T-002', cycle: false }]);
    expect(g.nodes).toHaveLength(2);
  });

  it('keeps only the first of duplicate ids', () => {
    const g = layout([{ id: 'T-001' }, { id: 'T-001' }]);
    expect(g.nodes).toHaveLength(1);
  });

  it('defaults a missing derived state to idle', () => {
    const board = parse(boardText([{ id: 'T-001' }]));
    expect(layoutGraph(board, new Map()).nodes[0]?.state).toBe('idle');
  });

  it('has no critical path without a chain', () => {
    const g = layout([{ id: 'T-001' }, { id: 'T-002' }]);
    expect(critical(g)).toEqual([]);
  });

  it('lays out an empty board as nothing', () => {
    expect(layout([])).toEqual({ nodes: [], edges: [], width: 0, height: 0 });
  });

  it('reduces crossings with barycentric ordering', () => {
    // T-011 and T-012 in layer 0; T-013 depends on T-012, T-014 on T-011: T-014 moves above T-013.
    const g = layout([
      { id: 'T-011' },
      { id: 'T-012' },
      { id: 'T-013', depends: ['T-012'] },
      { id: 'T-014', depends: ['T-011'] },
    ]);
    expect(node(g, 'T-014').order).toBe(0);
    expect(node(g, 'T-013').order).toBe(1);
  });

  it('is deterministic', () => {
    const tasks: Spec[] = [
      { id: 'T-011' },
      { id: 'T-012', depends: ['T-011', 'T-014'] },
      { id: 'T-013', depends: ['T-011'] },
      { id: 'T-014', depends: ['T-013', 'T-012'] },
    ];
    expect(layout(tasks)).toEqual(layout(tasks));
  });
});

/** Every not-done chain over non-cycle edges, by brute force. */
function longestChain(g: GraphLayout): number {
  const live = new Set(g.nodes.filter((n) => n.state !== 'done').map((n) => n.id));
  const succ = new Map<string, string[]>();
  for (const e of g.edges) {
    if (e.cycle || !live.has(e.from) || !live.has(e.to)) continue;
    succ.set(e.from, [...(succ.get(e.from) ?? []), e.to]);
  }
  const memo = new Map<string, number>();
  const len = (id: string): number => {
    const hit = memo.get(id);
    if (hit !== undefined) return hit;
    const v = 1 + Math.max(0, ...(succ.get(id) ?? []).map(len));
    memo.set(id, v);
    return v;
  };
  return Math.max(0, ...[...live].map(len));
}

describe('layoutGraph properties', () => {
  const arbBoard = fc.integer({ min: 0, max: 10 }).chain((n) =>
    fc.array(
      fc.record({
        done: fc.boolean(),
        deps: fc.uniqueArray(fc.integer({ min: 0, max: n + 1 }), { maxLength: 4 }),
      }),
      { minLength: n, maxLength: n },
    ),
  );

  it('layers edges forward and finds a maximal not-done critical chain', () => {
    fc.assert(
      fc.property(arbBoard, (raw) => {
        const g = layout(
          raw.map((t, i) => ({
            id: `T-${i}`,
            status: t.done ? 'done' : 'todo',
            depends: t.deps.map((d) => `T-${d}`),
          })),
        );
        const byId = new Map(g.nodes.map((n) => [n.id, n]));
        for (const e of g.edges) {
          if (e.cycle) continue;
          expect(byId.get(e.from)?.layer ?? -1).toBeLessThan(byId.get(e.to)?.layer ?? -1);
        }
        const crit = g.nodes.filter((n) => n.critical);
        for (const n of crit) expect(n.state).not.toBe('done');
        // A chain: order critical nodes by layer; each consecutive pair is a non-cycle edge.
        crit.sort((a, b) => a.layer - b.layer);
        for (let i = 1; i < crit.length; i++) {
          const from = crit[i - 1]?.id;
          const to = crit[i]?.id;
          expect(g.edges.some((e) => !e.cycle && e.from === from && e.to === to)).toBe(true);
        }
        // Empty, or a chain of 2+ tasks, and no longer chain exists.
        const longest = longestChain(g);
        expect(crit.length).toBe(longest >= 2 ? longest : 0);
      }),
      { numRuns: 300 },
    );
  });
});

describe('layoutGraph performance', () => {
  it('lays out 500 nodes and ~1.5k edges in under 20 ms median', () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const tasks: Spec[] = [];
    for (let i = 0; i < 500; i++) {
      const deps = new Set<string>();
      for (let k = 0; k < 3; k++) deps.add(`T-${Math.floor(rand() * 500)}`);
      tasks.push({ id: `T-${i}`, status: rand() < 0.3 ? 'done' : 'todo', depends: [...deps] });
    }
    const board = parse(boardText(tasks));
    const derived = derive(board, NOW);
    const edges = layoutGraph(board, derived).edges.length;
    expect(edges).toBeGreaterThan(1300);
    const times: number[] = [];
    for (let r = 0; r < 7; r++) {
      const t0 = performance.now();
      layoutGraph(board, derived);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    expect(times[3]).toBeLessThan(20);
  });
});

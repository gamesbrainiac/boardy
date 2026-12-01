/**
 * Pure dependency-graph layout (design: "No graph library", "Critical path"). No DOM, no Lit.
 *
 * 1. Edges run from a dependency to its dependent; edges to unknown ids are omitted.
 * 2. Cycles are broken by a DFS in file order; back-edges are marked `cycle`.
 * 3. Each node's layer is its longest path from a source over non-cycle edges.
 * 4. Nodes are ordered within layers by 4 barycentric sweeps (down, up, down, up),
 *    ties broken by file order.
 * 5. Nodes are placed on a fixed grid (constants below).
 * 6. The critical path is the longest chain, by node count, of not-done tasks over non-cycle
 *    edges (DP), and needs at least 2 tasks: a lone task is not a critical path. Ties break
 *    by file order of the chain's first node, then of each successor.
 *
 * Duplicate ids: the first task with the id wins, as in core. Output is fully deterministic.
 */
import type { Board, DerivedState } from '@boardy/core';

/** Outer margin around the graph, in px. */
export const GRAPH_PADDING = 16;
/** Horizontal distance between layer columns, in px. */
export const GRAPH_COL_WIDTH = 268;
/** Vertical distance between rows within a layer, in px. */
export const GRAPH_ROW_HEIGHT = 56;
/** Node box width, in px. */
export const GRAPH_NODE_WIDTH = 212;
/** Node box height, in px. */
export const GRAPH_NODE_HEIGHT = 36;

const SWEEPS = 4;

export interface GraphNode {
  id: string;
  /** Longest path from a source, over non-cycle edges. */
  layer: number;
  /** Position within the layer, from 0. */
  order: number;
  /** Top-left corner of the node box. */
  x: number;
  y: number;
  state: DerivedState;
  critical: boolean;
}

export interface GraphEdge {
  /** The dependency. */
  from: string;
  /** The dependent. */
  to: string;
  /** A DFS back-edge removed to make the graph acyclic. */
  cycle: boolean;
}

export interface GraphLayout {
  /** Sorted by layer, then order (keyboard order). */
  nodes: GraphNode[];
  /** In file order of the dependent, then its `depends` order. */
  edges: GraphEdge[];
  width: number;
  height: number;
}

export function layoutGraph(board: Board, derived: ReadonlyMap<string, DerivedState>): GraphLayout {
  // Nodes, first duplicate wins.
  const ids: string[] = [];
  const index = new Map<string, number>();
  for (const task of board.tasks) {
    if (index.has(task.id)) continue;
    index.set(task.id, ids.length);
    ids.push(task.id);
  }
  const n = ids.length;
  if (n === 0) return { nodes: [], edges: [], width: 0, height: 0 };

  // 1. Edges (dependency -> dependent), deduplicated, unknown ids omitted.
  const edgeFrom: number[] = [];
  const edgeTo: number[] = [];
  const out: number[][] = ids.map(() => []); // edge indexes leaving each node
  const seen = new Set<number>();
  for (const task of board.tasks) {
    const to = index.get(task.id) as number;
    if (seen.has(to)) continue;
    seen.add(to);
    const deps = new Set<number>();
    for (const dep of task.depends) {
      const from = index.get(dep);
      if (from === undefined || deps.has(from)) continue;
      deps.add(from);
      out[from]?.push(edgeFrom.length);
      edgeFrom.push(from);
      edgeTo.push(to);
    }
  }
  const m = edgeFrom.length;
  // Visit successors in file order of the dependent.
  for (const list of out) list.sort((a, b) => (edgeTo[a] as number) - (edgeTo[b] as number));

  // 2. Break cycles: iterative DFS in file order; an edge to a node on the stack is a back-edge.
  const cycle = new Array<boolean>(m).fill(false);
  const mark = new Uint8Array(n); // 0 unvisited, 1 on stack, 2 finished
  for (let root = 0; root < n; root++) {
    if (mark[root] !== 0) continue;
    const stack: [number, number][] = [[root, 0]];
    mark[root] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1] as [number, number];
      const [u, i] = top;
      const list = out[u] as number[];
      if (i >= list.length) {
        mark[u] = 2;
        stack.pop();
        continue;
      }
      top[1] = i + 1;
      const e = list[i] as number;
      const v = edgeTo[e] as number;
      if (mark[v] === 1) cycle[e] = true;
      else if (mark[v] === 0) {
        mark[v] = 1;
        stack.push([v, 0]);
      }
    }
  }

  // Acyclic adjacency.
  const succ: number[][] = ids.map(() => []);
  const pred: number[][] = ids.map(() => []);
  const indeg = new Array<number>(n).fill(0);
  for (let e = 0; e < m; e++) {
    if (cycle[e]) continue;
    const f = edgeFrom[e] as number;
    const t = edgeTo[e] as number;
    succ[f]?.push(t);
    pred[t]?.push(f);
    indeg[t] = (indeg[t] as number) + 1;
  }

  // Topological order (Kahn, file order seeds).
  const topo: number[] = [];
  for (let i = 0; i < n; i++) if (indeg[i] === 0) topo.push(i);
  for (let k = 0; k < topo.length; k++) {
    for (const v of succ[topo[k] as number] as number[]) {
      indeg[v] = (indeg[v] as number) - 1;
      if (indeg[v] === 0) topo.push(v);
    }
  }

  // 3. Longest-path layering.
  const layer = new Array<number>(n).fill(0);
  for (const u of topo) {
    for (const v of succ[u] as number[]) {
      if ((layer[v] as number) <= (layer[u] as number)) layer[v] = (layer[u] as number) + 1;
    }
  }
  let layerCount = 0;
  for (const l of layer) if (l + 1 > layerCount) layerCount = l + 1;
  const layers: number[][] = Array.from({ length: layerCount }, () => []);
  for (let i = 0; i < n; i++) layers[layer[i] as number]?.push(i);

  // 4. Barycentric ordering.
  const order = new Array<number>(n).fill(0);
  const renumber = (row: number[]) => {
    for (let k = 0; k < row.length; k++) order[row[k] as number] = k;
  };
  for (const row of layers) renumber(row);
  const sweep = (row: number[], adj: number[][]) => {
    const bary = new Map<number, number>();
    for (const u of row) {
      const nb = adj[u] as number[];
      let sum = 0;
      for (const v of nb) sum += order[v] as number;
      bary.set(u, nb.length > 0 ? sum / nb.length : (order[u] as number));
    }
    row.sort((a, b) => (bary.get(a) as number) - (bary.get(b) as number) || a - b);
    renumber(row);
  };
  for (let s = 0; s < SWEEPS; s++) {
    if (s % 2 === 0) for (let l = 1; l < layerCount; l++) sweep(layers[l] as number[], pred);
    else for (let l = layerCount - 2; l >= 0; l--) sweep(layers[l] as number[], succ);
  }

  // 6. Critical path: DP over not-done nodes in reverse topological order.
  const state = ids.map((id) => derived.get(id) ?? 'idle');
  const live = state.map((s) => s !== 'done');
  const best = new Array<number>(n).fill(0);
  const next = new Array<number>(n).fill(-1);
  for (let k = topo.length - 1; k >= 0; k--) {
    const u = topo[k] as number;
    if (!live[u]) continue;
    let len = 0;
    for (const v of succ[u] as number[]) {
      if (!live[v]) continue;
      const b = best[v] as number;
      if (b > len || (b === len && v < (next[u] as number))) {
        len = b;
        next[u] = v;
      }
    }
    best[u] = len + 1;
  }
  let start = -1;
  for (let i = 0; i < n; i++)
    if ((best[i] as number) > (start < 0 ? 1 : (best[start] as number))) start = i;
  const critical = new Array<boolean>(n).fill(false);
  for (let u = start; u >= 0; u = next[u] as number) critical[u] = true;

  // 5. Grid placement.
  let rows = 0;
  for (const row of layers) if (row.length > rows) rows = row.length;
  const nodes: GraphNode[] = [];
  for (const row of layers) {
    for (const i of row) {
      const l = layer[i] as number;
      const o = order[i] as number;
      nodes.push({
        id: ids[i] as string,
        layer: l,
        order: o,
        x: GRAPH_PADDING + l * GRAPH_COL_WIDTH,
        y: GRAPH_PADDING + o * GRAPH_ROW_HEIGHT,
        state: state[i] as DerivedState,
        critical: critical[i] as boolean,
      });
    }
  }
  const edges: GraphEdge[] = [];
  for (let e = 0; e < m; e++) {
    edges.push({
      from: ids[edgeFrom[e] as number] as string,
      to: ids[edgeTo[e] as number] as string,
      cycle: cycle[e] as boolean,
    });
  }
  return {
    nodes,
    edges,
    width: 2 * GRAPH_PADDING + (layerCount - 1) * GRAPH_COL_WIDTH + GRAPH_NODE_WIDTH,
    height: 2 * GRAPH_PADDING + (rows - 1) * GRAPH_ROW_HEIGHT + GRAPH_NODE_HEIGHT,
  };
}

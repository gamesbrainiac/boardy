/**
 * Pure replay state model (design: "Replay state model"). No DOM, no Lit.
 *
 * `stateAt` applies the first `step` history events to a starting state in which tasks with
 * known history are `not-started` and tasks with unknown history are `done` with
 * `beforeHistory`. `replayLayout` recomputes the critical path from the replayed states but
 * keeps every node position from the live layout, so nodes never move between steps.
 */
import type { Board, BoardHistory, ColumnKind, DerivedState, HistoryEvent } from '@boardy/core';
import { type GraphLayout, type GraphNode, layoutGraph } from './graph-layout.js';

export type ReplayState = DerivedState | 'not-started' | 'review';

export interface ReplayTaskState {
  readonly state: ReplayState;
  /** The claiming agent, while `claimed` or `review`. */
  readonly agent?: string;
  /** The task has no transition history: shown done, "finished before history began". */
  readonly beforeHistory: boolean;
}

export interface ReplayNode extends Omit<GraphNode, 'state'> {
  state: ReplayState;
  agent?: string;
  beforeHistory: boolean;
}

export interface ReplayLayout extends Omit<GraphLayout, 'nodes'> {
  nodes: ReplayNode[];
}

const KIND_STATE: Record<ColumnKind, ReplayState> = {
  backlog: 'ready',
  ready: 'ready',
  active: 'claimed',
  review: 'review',
  done: 'done',
  cancelled: 'done',
};

const withAgent = (state: ReplayState, agent: string | undefined): ReplayTaskState =>
  agent === undefined ? { state, beforeHistory: false } : { state, agent, beforeHistory: false };

function apply(
  prev: ReplayTaskState,
  event: HistoryEvent,
  kindOf: ReadonlyMap<string, ColumnKind>,
): ReplayTaskState {
  switch (event.kind) {
    case 'added':
      return withAgent('idle', undefined);
    case 'claimed':
      return withAgent('claimed', event.agent);
    case 'review':
      return withAgent('review', prev.agent ?? event.agent);
    case 'done':
      return withAgent('done', undefined);
    case 'released':
      return withAgent('ready', undefined);
    case 'move': {
      const kind = kindOf.get(event.column as string);
      const state = kind === undefined ? 'idle' : KIND_STATE[kind];
      const held = state === 'claimed' || state === 'review';
      return withAgent(state, held ? (prev.agent ?? event.agent) : undefined);
    }
  }
}

/** Per-task replay state after the first `step` events (clamped), keyed by id (first wins). */
export function stateAt(
  board: Board,
  hist: BoardHistory,
  step: number,
): Map<string, ReplayTaskState> {
  const result = new Map<string, ReplayTaskState>();
  for (const task of board.tasks) {
    if (result.has(task.id)) continue;
    result.set(
      task.id,
      hist.unknown.has(task.id)
        ? { state: 'done', beforeHistory: true }
        : { state: 'not-started', beforeHistory: false },
    );
  }
  const kindOf = new Map(board.columns.map((c) => [c.id, c.kind]));
  const end = Math.max(0, Math.min(step, hist.events.length));
  for (let i = 0; i < end; i++) {
    const event = hist.events[i] as HistoryEvent;
    const prev = result.get(event.taskId);
    if (prev) result.set(event.taskId, apply(prev, event, kindOf));
  }
  return result;
}

const VERB: Record<HistoryEvent['kind'], string> = {
  added: 'added',
  claimed: 'claimed',
  review: 'sent to review',
  done: 'done',
  released: 'released',
  move: 'moved to',
};

/** Readout text for an event, e.g. "T-001 claimed by a". */
export function describeEvent(event: HistoryEvent): string {
  const verb = event.kind === 'move' ? `${VERB.move} ${event.column}` : VERB[event.kind];
  return `${event.taskId} ${verb} by ${event.agent}`;
}

/**
 * The live layout's positions with replayed states and a critical path recomputed from them.
 * Done tasks are off the critical path; not-started tasks are remaining work and count.
 */
export function replayLayout(
  board: Board,
  hist: BoardHistory,
  step: number,
  baseLayout: GraphLayout,
): ReplayLayout {
  const states = stateAt(board, hist, step);
  const derived = new Map<string, DerivedState>();
  for (const [id, s] of states) {
    derived.set(id, s.state === 'not-started' || s.state === 'review' ? 'idle' : s.state);
  }
  const critical = new Set(
    layoutGraph(board, derived)
      .nodes.filter((n) => n.critical)
      .map((n) => n.id),
  );
  const nodes = baseLayout.nodes.map((n): ReplayNode => {
    const s = states.get(n.id) ?? { state: 'not-started', beforeHistory: false };
    return {
      ...n,
      state: s.state,
      ...(s.agent !== undefined ? { agent: s.agent } : {}),
      beforeHistory: s.beforeHistory,
      critical: critical.has(n.id),
    };
  });
  return { ...baseLayout, nodes };
}

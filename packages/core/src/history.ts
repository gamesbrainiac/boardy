/**
 * Board history reconstructed from the transition vocabulary in task Logs. Pure and
 * browser-safe. Matching is exact and case-sensitive; any other message is narration.
 */

import type { Board } from './board.js';
import { findCycles } from './deps.js';

export type HistoryKind = 'added' | 'claimed' | 'review' | 'done' | 'move' | 'released';

export interface HistoryEvent {
  /** Raw ISO-8601 UTC timestamp text from the Log line. */
  readonly timestamp: string;
  readonly taskId: string;
  readonly agent: string;
  readonly kind: HistoryKind;
  /** Target column id, for `move` events only. */
  readonly column?: string;
}

export interface BoardHistory {
  readonly events: HistoryEvent[];
  /** Ids of tasks with zero transition events. */
  readonly unknown: ReadonlySet<string>;
}

const TOKEN = /^\S+$/;

function classify(message: string): { kind: HistoryKind; column?: string } | undefined {
  switch (message) {
    case 'claimed':
      return { kind: 'claimed' };
    case 'sent to review':
      return { kind: 'review' };
    case 'done':
      return { kind: 'done' };
    case 'released':
      return { kind: 'released' };
  }
  const added = message.startsWith('added by ') ? message.slice(9) : undefined;
  if (added !== undefined && TOKEN.test(added)) return { kind: 'added' };
  const reclaimed = /^claimed \(reclaimed from (\S+)\)$/.exec(message);
  if (reclaimed) return { kind: 'claimed' };
  const column = message.startsWith('moved to ') ? message.slice(9) : undefined;
  if (column !== undefined && TOKEN.test(column)) return { kind: 'move', column };
  return undefined;
}

/** Derive events ordered by timestamp, then Log line order, then task file order. */
export function history(board: Board): BoardHistory {
  const keyed: { event: HistoryEvent; task: number; line: number }[] = [];
  const unknown = new Set<string>();
  board.tasks.forEach((task, taskIndex) => {
    let found = false;
    for (const entry of task.log) {
      const hit = classify(entry.message);
      if (!hit) continue;
      found = true;
      const event: HistoryEvent = {
        timestamp: entry.timestamp,
        taskId: task.id,
        agent: entry.agent,
        kind: hit.kind,
        ...(hit.column !== undefined ? { column: hit.column } : {}),
      };
      keyed.push({ event, task: taskIndex, line: entry.line });
    }
    if (!found) unknown.add(task.id);
  });
  keyed.sort(
    (a, b) =>
      (a.event.timestamp < b.event.timestamp
        ? -1
        : a.event.timestamp > b.event.timestamp
          ? 1
          : 0) ||
      a.line - b.line ||
      a.task - b.task,
  );
  return { events: dependencyFirst(board, keyed).map((k) => k.event), unknown };
}

interface Keyed {
  event: HistoryEvent;
  task: number;
  line: number;
}

/** Dependency edges between task indexes, minus unknown ids and edges inside cycles. */
function acyclicEdges(board: Board): number[][] {
  const index = new Map<string, number>();
  board.tasks.forEach((t, i) => {
    if (!index.has(t.id)) index.set(t.id, i);
  });
  const edges = board.tasks.map((t) =>
    t.depends.flatMap((d) => {
      const j = index.get(d);
      return j === undefined ? [] : [j];
    }),
  );
  const cyclic = new Set<string>();
  for (const cycle of findCycles(edges)) {
    cycle.forEach((from, k) => {
      cyclic.add(`${from}>${cycle[(k + 1) % cycle.length] as number}`);
    });
  }
  return edges.map((out, i) => out.filter((j) => !cyclic.has(`${i}>${j}`)));
}

/**
 * Within each run of equal timestamps (already in line/task order), emit events so that a
 * task's events follow those of the tasks it depends on; otherwise keep the existing order.
 */
function dependencyFirst(board: Board, sorted: Keyed[]): Keyed[] {
  const edges = acyclicEdges(board);
  const out: Keyed[] = [];
  let start = 0;
  while (start < sorted.length) {
    let end = start + 1;
    const ts = (sorted[start] as Keyed).event.timestamp;
    while (end < sorted.length && (sorted[end] as Keyed).event.timestamp === ts) end++;
    const group = sorted.slice(start, end);
    start = end;
    const pending = new Map<number, number>();
    for (const k of group) pending.set(k.task, (pending.get(k.task) ?? 0) + 1);
    while (group.length > 0) {
      const pick = group.findIndex((k) =>
        (edges[k.task] as number[]).every((d) => d === k.task || !pending.has(d)),
      );
      const [k] = group.splice(Math.max(pick, 0), 1) as [Keyed];
      out.push(k);
      const left = (pending.get(k.task) as number) - 1;
      if (left === 0) pending.delete(k.task);
      else pending.set(k.task, left);
    }
  }
  return out;
}

/**
 * Derived task states (board-format spec, "Derived task states"). Pure: `now` is always
 * injected, never read from a clock. The first matching rule wins:
 * done, stale, claimed, blocked, ready, idle.
 *
 * Decisions for malformed input, so the result is deterministic:
 * - Unknown (or missing) status: the task has no column kind. It cannot be `done` or `ready`,
 *   but claim and dependency rules still apply; otherwise it is `idle`.
 * - Unparseable or missing lease on a claimed task: not stale (`claimed`).
 * - Duplicate ids: the first task with the id is the dependency target, as in BD030/BD031.
 */

import type { Board } from './board.js';
import type { ColumnKind } from './columns.js';

/** Derived task state at a given `now` (board-format spec, "Derived task states"). */
export type DerivedState = 'done' | 'stale' | 'claimed' | 'blocked' | 'ready' | 'idle';

/** Compute each task's derived state at `now`, keyed by task id (first duplicate wins). */
export function derive(board: Board, now: Date): Map<string, DerivedState> {
  const kindOf = new Map<string, ColumnKind>(board.columns.map((c) => [c.id, c.kind]));
  const taskKind = (status: string | undefined): ColumnKind | undefined =>
    status === undefined ? undefined : kindOf.get(status);

  // A dependency is satisfied only by a task in a `done`-kind column.
  const satisfied = new Map<string, boolean>();
  for (const task of board.tasks) {
    if (!satisfied.has(task.id)) satisfied.set(task.id, taskKind(task.status) === 'done');
  }

  const result = new Map<string, DerivedState>();
  for (const task of board.tasks) {
    if (result.has(task.id)) continue;
    const kind = taskKind(task.status);
    let state: DerivedState;
    if (kind === 'done' || kind === 'cancelled') {
      state = 'done';
    } else if (task.agent !== undefined && Date.parse(task.lease ?? '') < now.getTime()) {
      state = 'stale';
    } else if (task.agent !== undefined) {
      state = 'claimed';
    } else if (task.depends.some((dep) => satisfied.get(dep) !== true)) {
      state = 'blocked';
    } else if (kind === 'backlog' || kind === 'ready') {
      state = 'ready';
    } else {
      state = 'idle';
    }
    result.set(task.id, state);
  }
  return result;
}

import type { DerivedState, Task } from '@boardy/core';

export const STATES = ['ready', 'blocked', 'claimed', 'stale', 'done', 'idle'] as const;

/** JSON-facing summary of a task (used by `list` and `show`). */
export function summarize(task: Task, state: DerivedState | undefined) {
  return {
    id: task.id,
    title: task.title,
    status: task.status ?? null,
    agent: task.agent ?? null,
    group: task.group ?? null,
    state: state ?? 'idle',
  };
}

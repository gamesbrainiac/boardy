import type { DerivedState } from '@boardy/core';

export interface StatusCounts {
  /** Tasks with derived state `claimed`. */
  active: number;
  ready: number;
  stale: number;
}

/** Counts the states shown in the status bar; other states are not summarized. */
export function countStates(states: ReadonlyMap<string, DerivedState>): StatusCounts {
  const counts: StatusCounts = { active: 0, ready: 0, stale: 0 };
  for (const state of states.values()) {
    if (state === 'claimed') counts.active++;
    else if (state === 'ready') counts.ready++;
    else if (state === 'stale') counts.stale++;
  }
  return counts;
}

export function formatStatusText({ active, ready, stale }: StatusCounts): string {
  return `$(project) ${active} active · ${ready} ready · ${stale} stale`;
}

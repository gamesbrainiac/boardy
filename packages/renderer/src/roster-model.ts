/** Pure roster derivation: registry agents plus agents referenced by tasks. No DOM, no Lit. */
import type { Board } from '@boardy/core';
import type { ViewModel } from './view-model.js';

export type AgentStatus = 'active' | 'stale' | 'idle';

export interface RosterEntry {
  id: string;
  name: string | undefined;
  role: string | undefined;
  model: string | undefined;
  /** Recorded token usage; undefined when none is recorded. */
  tokens: number | undefined;
  /** Ids of tasks currently claimed (live or stale) by the agent, in document order. */
  taskIds: string[];
  status: AgentStatus;
}

/** Registry agents first (registry order), then unregistered agents in order of first reference. */
export function toRoster(board: Board, vm: ViewModel): RosterEntry[] {
  const ids = new Set<string>(board.agents.keys());
  for (const card of vm.cards) if (card.agent !== undefined) ids.add(card.agent);
  return [...ids].map((id) => {
    const info = board.agents.get(id);
    const own = vm.cards.filter((c) => c.agent === id);
    const live = own.filter((c) => c.state === 'claimed').map((c) => c.id);
    const stale = own.filter((c) => c.state === 'stale').map((c) => c.id);
    return {
      id,
      name: info?.name,
      role: info?.role,
      model: info?.model,
      tokens: info?.tokens,
      taskIds: own.filter((c) => c.state === 'claimed' || c.state === 'stale').map((c) => c.id),
      status: live.length > 0 ? 'active' : stale.length > 0 ? 'stale' : 'idle',
    };
  });
}

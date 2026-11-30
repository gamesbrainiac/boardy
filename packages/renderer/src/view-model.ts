/**
 * Pure board-to-view-model mapping. No DOM and no Lit imports, so it is unit-testable in Node
 * and shared by every rendering path.
 */
import { type Board, type ColumnKind, type DerivedState, derive, parse } from '@boardy/core';

export const UNKNOWN_COLUMN_ID = 'unknown';
export const UNKNOWN_COLUMN_NAME = 'Unknown status';

export interface WipIndicator {
  limit: number;
  /** `count/limit`, e.g. "3/2". */
  label: string;
  exceeded: boolean;
}

export interface ColumnViewModel {
  id: string;
  name: string;
  kind: ColumnKind | undefined;
  count: number;
  wip: WipIndicator | undefined;
  /** True for the synthetic "Unknown status" column. */
  unknown: boolean;
}

export interface CardViewModel {
  id: string;
  title: string;
  /** Id of the column the card belongs to, or `unknown`. */
  columnId: string;
  state: DerivedState;
  priority: string | undefined;
  group: string | undefined;
  agent: string | undefined;
  acceptance: { done: number; total: number };
  /** Ids of unsatisfied dependencies. */
  blockers: string[];
  /** 1-based line of the task heading. */
  line: number;
}

export interface HeaderViewModel {
  title: string;
  counts: Record<DerivedState, number>;
  progress: { done: number; total: number; percent: number };
}

export interface ViewModel {
  header: HeaderViewModel;
  /** In frontmatter order, with the unknown-status column last when it has tasks. */
  columns: ColumnViewModel[];
  /** Cards in document order. */
  cards: CardViewModel[];
}

/** `board` takes precedence over `source`; neither yields an empty board. */
export function resolveBoard(input: {
  source?: string | undefined;
  board?: Board | undefined;
}): Board {
  return input.board ?? parse(input.source ?? '');
}

export function toViewModel(board: Board, now: Date): ViewModel {
  const states = derive(board, now);
  const columnById = new Map(board.columns.map((c) => [c.id, c]));

  // Dependencies resolve to the first task with an id; only done-kind columns satisfy.
  const firstById = new Map<string, (typeof board.tasks)[number]>();
  for (const t of board.tasks) if (!firstById.has(t.id)) firstById.set(t.id, t);
  const isSatisfied = (id: string): boolean => {
    const status = firstById.get(id)?.status;
    return status !== undefined && columnById.get(status)?.kind === 'done';
  };

  const counts: Record<DerivedState, number> = {
    ready: 0,
    blocked: 0,
    claimed: 0,
    stale: 0,
    done: 0,
    idle: 0,
  };
  let done = 0;
  let cancelled = 0;

  const cards: CardViewModel[] = board.tasks.map((t) => {
    const column = t.status === undefined ? undefined : columnById.get(t.status);
    const state = states.get(t.id) ?? 'idle';
    counts[state] += 1;
    if (column?.kind === 'done') done += 1;
    if (column?.kind === 'cancelled') cancelled += 1;
    return {
      id: t.id,
      title: t.title,
      columnId: column?.id ?? UNKNOWN_COLUMN_ID,
      state,
      priority: t.priority,
      group: t.group,
      agent: t.agent,
      acceptance: { done: t.acceptanceProgress.done, total: t.acceptanceProgress.total },
      blockers: t.depends.filter((dep) => !isSatisfied(dep)),
      line: t.span.heading + 1,
    };
  });

  const columns: ColumnViewModel[] = board.columns.map((c) => {
    const count = cards.filter((card) => card.columnId === c.id).length;
    return {
      id: c.id,
      name: c.name ?? c.id,
      kind: c.kind,
      count,
      wip:
        c.wip === undefined
          ? undefined
          : { limit: c.wip, label: `${count}/${c.wip}`, exceeded: count > c.wip },
      unknown: false,
    };
  });
  const unknownCount = cards.filter((card) => card.columnId === UNKNOWN_COLUMN_ID).length;
  if (unknownCount > 0) {
    columns.push({
      id: UNKNOWN_COLUMN_ID,
      name: UNKNOWN_COLUMN_NAME,
      kind: undefined,
      count: unknownCount,
      wip: undefined,
      unknown: true,
    });
  }

  const total = board.tasks.length - cancelled;
  return {
    header: {
      title: board.title ?? '',
      counts,
      progress: { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) },
    },
    columns,
    cards,
  };
}

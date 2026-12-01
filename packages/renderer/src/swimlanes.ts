/** Pure swimlane grouping. No DOM and no Lit imports, so it is unit-testable in Node. */
import type { CardViewModel, ColumnViewModel, ViewModel } from './view-model.js';

export type LaneBy = 'none' | 'group' | 'agent';
export const LANE_MODES: readonly LaneBy[] = ['none', 'group', 'agent'];
export const NO_LANE_LABEL = '(none)';

export interface LaneColumn {
  id: string;
  column: ColumnViewModel;
  cards: CardViewModel[];
}

export interface Lane {
  /** Grouping value; undefined for the single `none` lane and the "(none)" lane. */
  key: string | undefined;
  label: string;
  cards: CardViewModel[];
  /** Every column of the board, in order, each with this lane's cards. */
  columns: LaneColumn[];
}

export function normalizeLaneBy(v: unknown): LaneBy {
  return LANE_MODES.find((m) => m === v) ?? 'none';
}

export function toLanes(vm: ViewModel, by: LaneBy): Lane[] {
  const make = (key: string | undefined, label: string, cards: CardViewModel[]): Lane => ({
    key,
    label,
    cards,
    columns: vm.columns.map((column) => ({
      id: column.id,
      column,
      cards: cards.filter((c) => c.columnId === column.id),
    })),
  });
  if (by === 'none') return [make(undefined, '', vm.cards)];

  const groups = new Map<string, CardViewModel[]>();
  const missing: CardViewModel[] = [];
  for (const card of vm.cards) {
    const key = by === 'agent' ? card.agent : card.group;
    if (key === undefined) missing.push(card);
    else groups.set(key, [...(groups.get(key) ?? []), card]);
  }
  const lanes = [...groups].map(([key, cards]) => make(key, key, cards));
  if (missing.length > 0 || lanes.length === 0) lanes.push(make(undefined, NO_LANE_LABEL, missing));
  return lanes;
}

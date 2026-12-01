/** Lit templates and styles for the header, columns and task cards. No innerHTML anywhere. */
import type { Board, DerivedState } from '@boardy/core';
import { css, html, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';
import { chipColorRef, initials } from './agent-chip.js';
import { LANE_MODES, type Lane, type LaneBy, toLanes } from './swimlanes.js';
import type { CardViewModel, ColumnViewModel, HeaderViewModel, ViewModel } from './view-model.js';

/** Shared pieces: state dots, agent chips and the focus ring, used by every view. */
export const sharedStyles = css`
  [data-tone='ready'] {
    --_s: var(--_ready);
  }
  [data-tone='claimed'] {
    --_s: var(--_claimed);
  }
  [data-tone='review'] {
    --_s: var(--_review);
  }
  [data-tone='blocked'] {
    --_s: var(--_blocked);
  }
  [data-tone='stale'] {
    --_s: var(--_stale);
  }
  [data-tone='done'],
  [data-tone='idle'] {
    --_s: var(--_muted);
  }
  .dot {
    display: inline-block;
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--_s, var(--_muted));
  }
  .agent {
    --_agent: light-dark(var(--agent-light, var(--_muted)), var(--agent-dark, var(--_muted)));
  }
  .chip {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    box-sizing: border-box;
    border-radius: 9px;
    padding: 0 6px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
    color: var(--_chip-fg);
    background: var(--_agent);
  }
  .chip-model {
    font-weight: 500;
  }
  :focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 2px;
  }
`;

export const boardStyles = css`
  :host {
    display: block;
    background: var(--_bg);
    color: var(--_fg);
    font-family: var(--_font-family);
    font-size: var(--_font-size);
    line-height: 1.35;
    -webkit-font-smoothing: antialiased;
  }
  .header {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--_bg);
    border-bottom: 1px solid var(--_border);
    padding: 16px 24px 0;
  }
  /* Wide viewports dock the drawer sheet: the board keeps its full use beside it. */
  @media (min-width: 1200px) {
    :host([drawer-open]) {
      padding-right: 440px;
    }
  }
  @media (max-height: 480px) {
    .header {
      position: static;
    }
  }
  .header-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 32px;
  }
  .title-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-right: auto;
    min-width: 0;
  }
  .replaying {
    font-size: 12px;
    color: var(--_muted);
    border: 1px solid var(--_border);
    border-radius: 9px;
    padding: 1px 8px;
  }
  .title {
    margin: 0;
    font-size: 20px;
    font-weight: 600;
    line-height: 1.25;
  }
  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 24px;
  }
  .progress {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  progress {
    appearance: none;
    width: 120px;
    height: 6px;
    border: 0;
    border-radius: 3px;
    overflow: hidden;
    background: var(--_border);
    color: var(--_accent);
  }
  progress::-webkit-progress-bar {
    background: var(--_border);
  }
  progress::-webkit-progress-value {
    background: var(--_accent);
  }
  progress::-moz-progress-bar {
    background: var(--_accent);
  }
  .progress-pct {
    color: var(--_fg);
    font-weight: 600;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 12px;
    color: var(--_muted);
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .legend .n {
    color: var(--_fg);
    font-variant-numeric: tabular-nums;
  }
  .legend li[data-zero] .n {
    color: var(--_muted);
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-top: 12px;
  }
  .content {
    padding: 16px 24px 24px;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
    align-items: start;
    gap: 32px;
  }
  .lanes {
    min-width: 0;
  }
  @media (max-width: 899px) {
    .header {
      padding: 12px 16px 0;
    }
    .content {
      padding: 12px 16px 16px;
    }
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .board {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    padding: 2px 2px 8px;
    margin: -2px -2px 0;
  }
  /* Edge fades mark a row that scrolls; set from layout by the board element. */
  .board[data-overflow='end'] {
    mask-image: linear-gradient(to right, #000 calc(100% - 56px), transparent);
  }
  .board[data-overflow='start'] {
    mask-image: linear-gradient(to left, #000 calc(100% - 56px), transparent);
  }
  .board[data-overflow='both'] {
    mask-image: linear-gradient(to right, transparent, #000 56px, #000 calc(100% - 56px), transparent);
  }
  .column {
    flex: 1 1 0;
    min-width: 208px;
    max-width: 320px;
  }
  .column[data-empty] {
    /* min-width from .column would otherwise win over the 140px basis. */
    flex: 0 0 140px;
    min-width: 140px;
    max-width: 140px;
  }
  .column-header {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0 0 8px;
    padding: 0 2px;
    font-size: 13px;
    font-weight: 600;
  }
  .column-name {
    display: inline-block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .column-name::first-letter {
    text-transform: uppercase;
  }
  .count {
    margin-left: auto;
    font-size: 12px;
    font-weight: 400;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  .wip[data-exceeded='true'] {
    color: var(--_blocked-text);
    font-weight: 600;
  }
  .column-empty {
    margin: 0;
    padding: 12px 2px;
    border-top: 1px solid var(--_border);
    font-size: 12px;
    color: var(--_muted);
  }
  .cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: var(--_surface);
    border: 1px solid var(--_border);
    border-left: 3px solid color-mix(in srgb, var(--_s) 45%, var(--_border));
    border-radius: var(--_radius);
    padding: 8px 10px 10px 10px;
    cursor: pointer;
  }
  .card[data-tone='done'],
  .card[data-tone='idle'] {
    border-left-color: var(--_border);
  }
  .card.agent[data-tone='claimed'] {
    border-left-color: var(--_agent);
  }
  .card:hover {
    border-top-color: color-mix(in srgb, var(--_muted) 45%, var(--_border));
    border-right-color: color-mix(in srgb, var(--_muted) 45%, var(--_border));
    border-bottom-color: color-mix(in srgb, var(--_muted) 45%, var(--_border));
  }
  .card-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 20px;
  }
  .card-id {
    font-size: 12px;
    font-weight: 600;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  .reveal {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    margin: -2px -4px -2px auto;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
    opacity: 0;
  }
  .reveal svg {
    width: 14px;
    height: 14px;
  }
  .card:hover .reveal,
  .card:focus-within .reveal,
  .reveal:focus-visible {
    opacity: 1;
  }
  @media (hover: none) {
    .reveal {
      opacity: 1;
    }
  }
  .reveal:hover {
    color: var(--_fg);
    background: color-mix(in srgb, var(--_muted) 14%, transparent);
  }
  .card-title {
    margin: 0;
    font-size: 13px;
    font-weight: 500;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    margin-top: 4px;
    font-size: 12px;
    color: var(--_muted);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--_fg);
  }
  .meta .chip {
    margin-left: auto;
  }
  .acceptance {
    font-variant-numeric: tabular-nums;
  }
  .blockers {
    font-size: 12px;
    color: var(--_blocked-text);
  }
  .lane-control {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--_muted);
  }
  .segments {
    display: inline-flex;
    padding: 2px;
    gap: 2px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
  }
  .segment {
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
    font: inherit;
    padding: 2px 10px;
  }
  .segment:hover {
    color: var(--_fg);
  }
  .segment[aria-checked='true'] {
    background: var(--_surface);
    color: var(--_fg);
    font-weight: 600;
  }
  .lane + .lane {
    margin-top: 20px;
  }
  .lane-header {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: 0 0 10px;
    font-size: 13px;
    font-weight: 600;
  }
  .lane-header .count {
    margin-left: 0;
  }
`;

export const tabStyles = css`
  .tabs {
    display: flex;
    gap: 20px;
  }
  .tab {
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
    font: inherit;
    padding: 6px 0 8px;
    margin-bottom: -1px;
  }
  .tab:hover {
    color: var(--_fg);
  }
  .tab[aria-selected='true'] {
    color: var(--_fg);
    font-weight: 600;
    border-bottom-color: var(--_accent);
  }
`;

type RevealHandler = (card: CardViewModel) => void;

/** Visual tone of a card: its derived state, or `review` for an idle task in a review column. */
export function toneOf(state: DerivedState, columnKind: string | undefined): string {
  return state === 'idle' && columnKind === 'review' ? 'review' : state;
}

export function agentChip(agent: string | undefined, board: Board) {
  if (agent === undefined) return nothing;
  const model = board.agents.get(agent)?.model;
  const label = model === undefined ? `Agent ${agent}` : `Agent ${agent}, model ${model}`;
  return html`<span
    class="chip agent"
    data-agent-chip
    role="img"
    aria-label=${label}
    ${ref(chipColorRef(agent))}
    ><span class="chip-initials" aria-hidden="true">${initials(agent)}</span
    >${model === undefined ? nothing : html`<span class="chip-model" aria-hidden="true">${model}</span>`}</span
  >`;
}

const revealIcon = html`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5H3.5v9h9V10M9 3.5h3.5V7M12.5 3.5 7 9"/></svg>`;

function taskCard(
  card: CardViewModel,
  board: Board,
  onReveal: RevealHandler,
  tabStop: string,
  kind: string | undefined,
) {
  const { done, total } = card.acceptance;
  const stop = card.id === tabStop;
  const tone = toneOf(card.state, kind);
  const threaded = card.state === 'claimed' ? card.agent : undefined;
  return html`<article class="card ${threaded === undefined ? '' : 'agent'}" data-task-id=${card.id} data-tone=${tone} tabindex=${stop ? 0 : -1} aria-label="${card.id} ${card.title}" ${ref(chipColorRef(threaded))}>
    <div class="card-head"><span class="card-id">${card.id}</span>
      <button type="button" class="reveal" data-reveal tabindex=${stop ? 0 : -1} aria-label="Reveal ${card.id} in source" title="Reveal in source" @click=${() => onReveal(card)}>${revealIcon}</button>
    </div>
    <p class="card-title">${card.title}</p>
    <div class="meta">
      <span class="badge" data-state=${card.state}><span class="dot" aria-hidden="true"></span>${tone === 'review' ? 'review' : card.state}</span>
      ${card.group === undefined ? nothing : html`<span class="group">${card.group}</span>`}
      ${card.priority === undefined ? nothing : html`<span class="priority" data-priority=${card.priority}>${card.priority}</span>`}
      ${total === 0 ? nothing : html`<span class="acceptance" aria-label="Acceptance ${done} of ${total}">${done}/${total}</span>`}
      ${agentChip(card.agent, board)}
    </div>
    ${
      card.blockers.length === 0
        ? nothing
        : html`<div class="blockers" data-blockers>Blocked by ${card.blockers.join(', ')}</div>`
    }
  </article>`;
}

function column(
  col: ColumnViewModel,
  cards: CardViewModel[],
  board: Board,
  onReveal: RevealHandler,
  tabStop: string,
  idPrefix = '',
) {
  const headingId = `col-${idPrefix}${col.id}`;
  const own = cards.filter((c) => c.columnId === col.id);
  return html`<section class="column" data-column-id=${col.id} ?data-empty=${own.length === 0} aria-labelledby=${headingId}>
    <h3 class="column-header" id=${headingId} data-column-header>
      <span class="column-name">${col.name}</span>
      ${
        col.wip === undefined
          ? html`<span class="count">${col.count}</span>`
          : html`<span class="count wip" data-wip data-exceeded=${col.wip.exceeded} aria-label=${`${col.wip.label} work in progress${col.wip.exceeded ? ', limit exceeded' : ''}`}>${col.wip.label}</span>`
      }
    </h3>
    ${
      own.length === 0
        ? html`<p class="column-empty">No tasks</p>`
        : html`<div class="cards">${repeat(
            own,
            (c) => c.id,
            (c) => taskCard(c, board, onReveal, tabStop, col.kind),
          )}</div>`
    }
  </section>`;
}

const LEGEND: [DerivedState, string][] = [
  ['ready', 'ready'],
  ['claimed', 'claimed'],
  ['blocked', 'blocked'],
  ['stale', 'stale'],
  ['done', 'done'],
  ['idle', 'idle'],
];

/** Progress meter and per-state legend; the legend doubles as the header's state counts. */
export function renderSummary(header: HeaderViewModel) {
  const { done, total, percent } = header.progress;
  return html`<div class="summary">
    <div class="progress" data-progress>
      <progress max=${Math.max(total, 1)} .value=${done} aria-label=${`Progress: ${done} of ${total} done`}></progress>
      <span class="progress-pct">${percent}%</span><span>${done}/${total} done</span>
    </div>
    <ul class="legend" aria-label="Tasks by state" data-counts>
      ${LEGEND.map(
        ([s, label]) =>
          html`<li data-tone=${s} data-state=${s} ?data-zero=${header.counts[s] === 0}><span class="dot" aria-hidden="true"></span>${label} <span class="n">${header.counts[s]}</span></li>`,
      )}
    </ul>
  </div>`;
}

/** Id of the single card in the tab order: the remembered one if it still exists, else the first. */
export function tabStopId(vm: ViewModel, remembered: string | undefined): string {
  if (remembered !== undefined && vm.cards.some((c) => c.id === remembered)) return remembered;
  for (const col of vm.columns) {
    const first = vm.cards.find((c) => c.columnId === col.id);
    if (first) return first.id;
  }
  return '';
}

/** The Lanes radiogroup: None, Group or Agent. */
export function renderLaneControl(by: LaneBy, onLaneChange: (by: LaneBy) => void) {
  return html`<div class="lane-control" role="radiogroup" aria-label="Lanes" @keydown=${(e: KeyboardEvent) => laneKeys(e, by, onLaneChange)}><span class="lane-label" aria-hidden="true">Lanes</span><span class="segments">${LANE_MODES.map((m) => html`<button type="button" role="radio" class="segment" data-lane-mode=${m} aria-checked=${m === by} tabindex=${m === by ? 0 : -1} @click=${() => onLaneChange(m)}>${LANE_LABELS[m]}</button>`)}</span></div>`;
}

export function renderColumns(
  vm: ViewModel,
  board: Board,
  onReveal: RevealHandler,
  tabStop: string,
  by: LaneBy = 'none',
) {
  if (by === 'none') {
    return html`<div class="board">${repeat(
      vm.columns,
      (c) => c.id,
      (c) => column(c, vm.cards, board, onReveal, tabStop),
    )}</div>`;
  }
  return repeat(
    toLanes(vm, by),
    (l) => l.key ?? '\u0000none',
    (lane) => renderLane(lane, board, onReveal, tabStop, by),
  );
}

/** Radiogroup keys: arrows select and focus the neighbouring mode, Home/End the first/last. */
function laneKeys(e: KeyboardEvent, by: LaneBy, onChange: (by: LaneBy) => void): void {
  const i = LANE_MODES.indexOf(by);
  let next: number;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % LANE_MODES.length;
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
    next = (i + LANE_MODES.length - 1) % LANE_MODES.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = LANE_MODES.length - 1;
  else return;
  e.preventDefault();
  e.stopPropagation();
  const mode = LANE_MODES[next] as LaneBy;
  onChange(mode);
  const group = e.currentTarget as HTMLElement;
  void Promise.resolve().then(() =>
    group.querySelector<HTMLElement>(`[data-lane-mode="${mode}"]`)?.focus(),
  );
}

const LANE_LABELS: Record<LaneBy, string> = { none: 'None', group: 'Group', agent: 'Agent' };

function renderLane(
  lane: Lane,
  board: Board,
  onReveal: RevealHandler,
  tabStop: string,
  by: LaneBy,
) {
  const slug = lane.key === undefined ? 'none' : `k-${lane.key.replace(/[^\w-]/g, '_')}`;
  const headingId = `lane-${slug}`;
  const agentLane = by === 'agent' && lane.key !== undefined;
  return html`<section class="lane" data-lane=${lane.label} aria-labelledby=${headingId}>
    <h3 class="lane-header" id=${headingId} data-lane-header>${
      agentLane ? agentChip(lane.key, board) : nothing
    }<span class="lane-name">${lane.label}</span><span class="count">${lane.cards.length}</span></h3>
    <div class="board" role="group" tabindex="0" aria-labelledby=${headingId}>${repeat(
      lane.columns,
      (c) => c.id,
      (c) => column(c.column, c.cards, board, onReveal, tabStop, `${slug}-`),
    )}</div>
  </section>`;
}

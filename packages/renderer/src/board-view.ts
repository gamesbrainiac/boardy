/** Lit templates and styles for the header, columns and task cards. No innerHTML anywhere. */
import type { Board } from '@boardy/core';
import { css, html, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';
import { chipColorRef, initials } from './agent-chip.js';
import type { CardViewModel, ColumnViewModel, ViewModel } from './view-model.js';

export const boardStyles = css`
  :host {
    display: block;
    background: var(--_bg);
    color: var(--_fg);
    font-family: var(--_font-family);
    font-size: var(--_font-size);
  }
  .board {
    display: flex;
    gap: var(--_space);
    align-items: flex-start;
    overflow-x: auto;
    padding: var(--_space);
  }
  .column {
    flex: 0 0 240px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    padding: var(--_space);
  }
  .column-header {
    display: flex;
    justify-content: space-between;
    margin: 0 0 var(--_space);
    font-size: 1em;
  }
  .wip[data-exceeded='true'] {
    color: var(--_warn);
    font-weight: 700;
  }
  .card {
    background: var(--_card-bg);
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    padding: var(--_space);
    margin-bottom: var(--_space);
  }
  .card-id {
    color: var(--_muted);
    margin-right: 4px;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
    color: var(--_muted);
  }
  .badge {
    border: 1px solid var(--_border);
    border-radius: 999px;
    padding: 0 6px;
    color: var(--_fg);
  }
  .badge[data-state='blocked'],
  .badge[data-state='stale'] {
    border-color: var(--_warn);
    color: var(--_warn);
  }
  .badge[data-state='claimed'],
  .badge[data-state='ready'] {
    border-color: var(--_accent);
    color: var(--_accent);
  }
  .chip {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    border-radius: 999px;
    padding: 0 6px;
    color: var(--_chip-fg);
    background: light-dark(var(--chip-color), hsl(from var(--chip-color) h s 68%));
  }
  .card:focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 1px;
  }
  .reveal {
    float: right;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    background: transparent;
    color: var(--_muted);
    cursor: pointer;
    padding: 0 4px;
  }
  .reveal:hover,
  .reveal:focus-visible {
    color: var(--_accent);
    border-color: var(--_accent);
  }
  .chip-model {
    opacity: 0.85;
  }
`;

type RevealHandler = (card: CardViewModel) => void;

function agentChip(card: CardViewModel, board: Board) {
  if (card.agent === undefined) return nothing;
  const model = board.agents.get(card.agent)?.model;
  const label = model === undefined ? `Agent ${card.agent}` : `Agent ${card.agent}, model ${model}`;
  return html`<span
    class="chip"
    data-agent-chip
    role="img"
    aria-label=${label}
    ${ref(chipColorRef(card.agent))}
    ><span class="chip-initials" aria-hidden="true">${initials(card.agent)}</span
    >${model === undefined ? nothing : html`<span class="chip-model" aria-hidden="true">${model}</span>`}</span
  >`;
}

function taskCard(card: CardViewModel, board: Board, onReveal: RevealHandler, tabStop: string) {
  const { done, total } = card.acceptance;
  const stop = card.id === tabStop;
  return html`<article class="card" data-task-id=${card.id} tabindex=${stop ? 0 : -1} aria-label="${card.id} ${card.title}">
    <div class="card-title"><span class="card-id">${card.id}</span>${card.title}
      <button type="button" class="reveal" data-reveal tabindex=${stop ? 0 : -1} aria-label="Reveal ${card.id} in source" title="Reveal in source" @click=${() => onReveal(card)}>&#8599;</button>
    </div>
    <div class="meta">
      <span class="badge" data-state=${card.state}>${card.state}</span>
      ${card.priority === undefined ? nothing : html`<span class="priority" data-priority=${card.priority}>${card.priority}</span>`}
      ${card.group === undefined ? nothing : html`<span class="group">${card.group}</span>`}
      ${total === 0 ? nothing : html`<span class="acceptance" aria-label="Acceptance ${done} of ${total}">${done}/${total}</span>`}
      ${agentChip(card, board)}
    </div>
    ${
      card.blockers.length === 0
        ? nothing
        : html`<div class="blockers" data-blockers>Blocked by: ${card.blockers.join(', ')}</div>`
    }
  </article>`;
}

function column(
  col: ColumnViewModel,
  cards: CardViewModel[],
  board: Board,
  onReveal: RevealHandler,
  tabStop: string,
) {
  const headingId = `col-${col.id}`;
  return html`<section class="column" data-column-id=${col.id} aria-labelledby=${headingId}>
    <h3 class="column-header" id=${headingId} data-column-header>
      <span class="column-name">${col.name}</span>
      ${
        col.wip === undefined
          ? html`<span class="count">${col.count}</span>`
          : html`<span class="count wip" data-wip data-exceeded=${col.wip.exceeded} aria-label=${`${col.wip.label} work in progress${col.wip.exceeded ? ', limit exceeded' : ''}`}>${col.wip.label}</span>`
      }
    </h3>
    ${repeat(
      cards.filter((c) => c.columnId === col.id),
      (c) => c.id,
      (c) => taskCard(c, board, onReveal, tabStop),
    )}
  </section>`;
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

export function renderColumns(
  vm: ViewModel,
  board: Board,
  onReveal: RevealHandler,
  tabStop: string,
) {
  return html`<div class="board">${repeat(
    vm.columns,
    (c) => c.id,
    (c) => column(c, vm.cards, board, onReveal, tabStop),
  )}</div>`;
}

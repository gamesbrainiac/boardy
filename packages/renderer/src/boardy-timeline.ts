import type { Board } from '@boardy/core';
import { css, html, LitElement, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { chipColorRef, initials } from './agent-chip.js';
import { ClockController } from './clock.js';
import { themeStyles } from './theme.js';
import { TIMELINE_CAP, toTimeline } from './timeline-model.js';

/** Activity timeline: every task log entry, newest first, separated by UTC day. */
export class BoardyTimeline extends LitElement {
  static override properties = {
    board: { attribute: false },
    now: { attribute: false },
    agent: { state: true },
    group: { state: true },
    limit: { state: true },
  };

  static override styles = [
    themeStyles,
    css`
      :host {
        display: block;
        padding: var(--_space);
      }
      .filters {
        display: flex;
        gap: var(--_space);
        margin-bottom: var(--_space);
      }
      select,
      .more {
        font: inherit;
        color: var(--_fg);
        background: var(--_bg);
        border: 1px solid var(--_border);
        border-radius: var(--_radius);
        padding: 2px var(--_space);
      }
      .more {
        cursor: pointer;
      }
      h3 {
        margin: var(--_space) 0 4px;
        font-size: 1em;
        color: var(--_muted);
        border-bottom: 1px solid var(--_border);
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .entry {
        display: grid;
        grid-template-columns: auto auto auto auto 1fr;
        align-items: center;
        gap: var(--_space);
        padding: 4px var(--_space);
        border-radius: var(--_radius);
        cursor: pointer;
      }
      .entry:hover,
      .entry:focus-visible {
        background: var(--_card-bg);
      }
      .entry:focus-visible {
        outline: 2px solid var(--_accent);
      }
      .time,
      .relative {
        color: var(--_muted);
        font-variant-numeric: tabular-nums;
      }
      .task-id {
        font-weight: 600;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 2em;
        padding: 0 4px;
        border-radius: 999px;
        font-size: 0.85em;
        color: var(--_chip-fg);
        background: light-dark(var(--chip-color), hsl(from var(--chip-color) h s 68%));
      }
      .empty {
        color: var(--_muted);
      }
    `,
  ];

  declare board: Board | undefined;
  declare now: Date | string | undefined;
  declare agent: string;
  declare group: string;
  declare limit: number;

  constructor() {
    super();
    this.agent = '';
    this.group = '';
    this.limit = TIMELINE_CAP;
    new ClockController(this, () => this.now === undefined);
  }

  private setFilter(key: 'agent' | 'group', value: string): void {
    this[key] = value;
    this.limit = TIMELINE_CAP;
  }

  /** Space activates like Enter; Enter itself is handled by the board's card activation. */
  private onKey(e: KeyboardEvent): void {
    if (e.key === ' ' && e.currentTarget instanceof HTMLElement) {
      e.preventDefault();
      e.currentTarget.click();
    }
  }

  private select(key: 'agent' | 'group', label: string, options: string[], value: string) {
    return html`<label>${label}
      <select data-filter=${key} @change=${(e: Event) => this.setFilter(key, (e.target as HTMLSelectElement).value)}>
        <option value="" ?selected=${value === ''}>All</option>
        ${options.map((o) => html`<option value=${o} ?selected=${o === value}>${o}</option>`)}
      </select></label
    >`;
  }

  override render() {
    if (this.board === undefined) return nothing;
    const now = new Date(this.now ?? Date.now());
    const t = toTimeline(
      this.board,
      now,
      { agent: this.agent || undefined, group: this.group || undefined },
      this.limit,
    );
    return html`<div class="filters">
        ${this.select('agent', 'Agent', t.agents, this.agent)}
        ${t.groups.length > 0 ? this.select('group', 'Group', t.groups, this.group) : nothing}
      </div>
      ${t.days.length === 0 ? html`<p class="empty">No activity.</p>` : nothing}
      ${t.days.map(
        (d) => html`<section data-day=${d.day}>
          <h3>${d.day}</h3>
          <ul>
            ${d.entries.map(
              (
                e,
              ) => html`<li class="entry" data-entry data-task-id=${e.taskId} tabindex="0" @keydown=${(ev: KeyboardEvent) => this.onKey(ev)}>
                <span class="time" title=${e.timestamp}>${e.time}</span>
                <span class="relative" data-relative>${e.relative}</span>
                <span class="chip" data-agent=${e.agent} role="img" aria-label=${`Agent ${e.agent}`} ${ref(chipColorRef(e.agent))}><span aria-hidden="true">${initials(e.agent)}</span></span>
                <span class="task-id">${e.taskId}</span>
                <span class="message">${e.message}</span>
              </li>`,
            )}
          </ul>
        </section>`,
      )}
      ${
        t.hasMore
          ? html`<button type="button" class="more" data-show-more @click=${() => {
              this.limit += TIMELINE_CAP;
            }}>Show more</button>`
          : nothing
      }`;
  }
}

if (!customElements.get('boardy-timeline')) {
  customElements.define('boardy-timeline', BoardyTimeline);
}

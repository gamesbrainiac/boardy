import type { Board } from '@boardy/core';
import { css, html, LitElement, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { chipColorRef, initials } from './agent-chip.js';
import { sharedStyles } from './board-view.js';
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
    sharedStyles,
    css`
      :host {
        display: block;
        max-width: 960px;
      }
      .filters {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 16px;
        margin-bottom: 8px;
        font-size: 12px;
        color: var(--_muted);
      }
      label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      select,
      .more {
        font: inherit;
        font-size: 12px;
        color: var(--_fg);
        background: var(--_surface);
        border: 1px solid var(--_border);
        border-radius: var(--_radius);
        padding: 3px 8px;
      }
      .more {
        cursor: pointer;
        margin-top: 16px;
      }
      section + section {
        margin-top: 8px;
      }
      h3 {
        position: sticky;
        top: var(--_header-h, 0px);
        z-index: 1;
        margin: 0;
        padding: 10px 0 6px;
        font-size: 12px;
        font-weight: 600;
        color: var(--_muted);
        background: var(--_bg);
        border-bottom: 1px solid var(--_border);
        font-variant-numeric: tabular-nums;
      }
      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .entry {
        display: grid;
        grid-template-columns: 4.6em 4.4em 5.6em 2.2em minmax(0, 1fr);
        align-items: baseline;
        gap: 12px;
        padding: 7px 8px 7px 14px;
        border-left: 2px solid var(--_agent);
        cursor: pointer;
      }
      .entry:hover {
        background: var(--_surface);
      }
      .time,
      .relative {
        color: var(--_muted);
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
      .time {
        color: var(--_fg);
      }
      .task-id {
        font-weight: 600;
        font-size: 12px;
        font-variant-numeric: tabular-nums;
      }
      .chip {
        justify-self: start;
      }
      .message {
        overflow-wrap: anywhere;
      }
      .empty {
        color: var(--_muted);
      }
      @media (max-width: 599px) {
        .entry {
          grid-template-columns: 4.6em 5.6em 2.2em minmax(0, 1fr);
        }
        .relative {
          display: none;
        }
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
              ) => html`<li class="entry agent" data-entry data-task-id=${e.taskId} tabindex="0" @keydown=${(ev: KeyboardEvent) => this.onKey(ev)} ${ref(chipColorRef(e.agent))}>
                <span class="time" title=${e.timestamp}>${e.time}</span>
                <span class="relative" data-relative>${e.relative}</span>
                <span class="task-id">${e.taskId}</span>
                <span class="chip agent" data-agent=${e.agent} role="img" aria-label=${`Agent ${e.agent}`}><span aria-hidden="true">${initials(e.agent)}</span></span>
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

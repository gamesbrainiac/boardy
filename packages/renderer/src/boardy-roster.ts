/** Agent roster rail templates. Lit templates only, no innerHTML. The roster is the legend for
 * agent threads: each entry carries the agent's colour as a rail and a chip. */
import { css, html, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { chipColorRef, initials } from './agent-chip.js';
import { exactTokens, formatTokens } from './format-tokens.js';
import type { RosterEntry } from './roster-model.js';

export const rosterStyles = css`
  .roster {
    position: sticky;
    top: calc(var(--_header-h, 0px) + 16px);
    min-width: 0;
  }
  @media (max-width: 899px) {
    .roster {
      position: static;
      border-top: 1px solid var(--_border);
      padding-top: 16px;
    }
  }
  .roster h3 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin: 0 0 8px;
    font-size: 13px;
    font-weight: 600;
  }
  .roster ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .roster-empty {
    margin: 0;
    font-size: 12px;
    color: var(--_muted);
  }
  .roster-entry {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 2px 8px;
    padding: 4px 0 4px 10px;
    border-left: 3px solid var(--_agent);
  }
  .roster-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .roster-status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: var(--_muted);
  }
  .roster-status[data-tone='claimed'] {
    color: var(--_fg);
  }
  .roster-detail {
    grid-column: 2 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
    font-size: 12px;
    color: var(--_muted);
  }
  .roster-tokens {
    grid-column: 2 / -1;
    font-size: 12px;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  .roster-tasks {
    color: var(--_fg);
    font-variant-numeric: tabular-nums;
  }
`;

const STATUS_TONE = { active: 'claimed', stale: 'stale', idle: 'idle' } as const;

function entry(e: RosterEntry) {
  return html`<li class="roster-entry agent" data-agent-id=${e.id} aria-label=${e.tokens === undefined ? nothing : `${e.name ?? e.id}, ${e.status}, ${exactTokens(e.tokens)} tokens`} ${ref(chipColorRef(e.id))}>
    <span class="chip agent" role="img" aria-label=${`Agent ${e.id}`}
      ><span aria-hidden="true">${initials(e.id)}</span></span
    >
    <span class="roster-name" title=${e.id}>${e.name ?? e.id}</span>
    <span class="roster-status" data-tone=${STATUS_TONE[e.status]}><span class="dot" aria-hidden="true"></span><span data-agent-status data-status=${e.status}>${e.status}</span></span>
    <span class="roster-detail">${e.name === undefined ? nothing : html`<span>${e.id}</span>`}${
      e.role === undefined ? nothing : html`<span>${e.role}</span>`
    }${e.model === undefined ? nothing : html`<span>${e.model}</span>`}<span class="roster-tasks" data-agent-tasks>${e.taskIds.join(', ')}</span></span>${
      e.tokens === undefined
        ? nothing
        : html`<span class="roster-tokens" data-agent-tokens aria-hidden="true">${formatTokens(e.tokens)} tokens</span>`
    }
  </li>`;
}

export function renderRoster(entries: RosterEntry[]) {
  return html`<aside class="roster" data-roster aria-label="Agent roster">
    <h3>Agents <span class="count">${entries.length}</span></h3>
    ${
      entries.length === 0
        ? html`<p class="roster-empty">No agents yet.</p>`
        : html`<ul>${entries.map(entry)}</ul>`
    }
  </aside>`;
}

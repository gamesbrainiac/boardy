/** Agent roster sidebar templates. Lit templates only, no innerHTML. */
import { css, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { agentColor, initials } from './agent-chip.js';
import type { RosterEntry } from './roster-model.js';

export const rosterStyles = css`
  .roster {
    flex: 0 0 220px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    padding: var(--_space);
  }
  .roster h3 {
    margin: 0 0 var(--_space);
    font-size: 1em;
  }
  .roster ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .roster-entry {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px var(--_space);
    margin-bottom: var(--_space);
  }
  .roster-entry .chip {
    grid-row: span 2;
    align-self: center;
  }
  .roster-detail {
    color: var(--_muted);
  }
  .roster-status[data-status='stale'] {
    color: var(--_warn);
  }
  .roster-status[data-status='active'] {
    color: var(--_accent);
  }
`;

function entry(e: RosterEntry) {
  const detail = [e.role, e.model].filter((v) => v !== undefined).join(' · ');
  return html`<li class="roster-entry" data-agent-id=${e.id}>
    <span class="chip" role="img" aria-label=${`Agent ${e.id}`} style=${styleMap({ '--chip-color': agentColor(e.id) })}
      ><span aria-hidden="true">${initials(e.id)}</span></span
    >
    <span class="roster-name"><strong>${e.name ?? e.id}</strong>${e.name === undefined ? nothing : html` <span class="roster-detail">${e.id}</span>`}
      <span class="roster-status" data-agent-status data-status=${e.status}>${e.status}</span></span>
    <span class="roster-detail">${detail}${detail === '' || e.taskIds.length === 0 ? nothing : ' · '}<span data-agent-tasks>${e.taskIds.join(', ')}</span></span>
  </li>`;
}

export function renderRoster(entries: RosterEntry[]) {
  return html`<aside class="roster" data-roster aria-label="Agent roster">
    <h3>Agents</h3>
    <ul>${entries.map(entry)}</ul>
  </aside>`;
}

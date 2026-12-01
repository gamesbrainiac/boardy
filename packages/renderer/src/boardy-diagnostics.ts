import type { Board } from '@boardy/core';
import { type Diagnostic, validate } from '@boardy/core';
import { css, html, LitElement, nothing } from 'lit';
import { themeStyles } from './theme.js';

/** Validation diagnostics for a board, split by severity. */
export function splitDiagnostics(
  board: Board,
  now: Date,
): { errors: Diagnostic[]; warnings: Diagnostic[] } {
  const all = validate(board, { now });
  return {
    errors: all.filter((d) => d.severity === 'error'),
    warnings: all.filter((d) => d.severity !== 'error'),
  };
}

/** Empty-state message for a board with zero tasks. */
export const emptyState = () =>
  html`<p data-empty-state role="status">No tasks yet. Add a task heading to the board file to see it here.</p>`;

/**
 * Banner listing validation errors (code, message, line) and a collapsed warning count.
 * Renders nothing when there is nothing to report.
 */
export class BoardyDiagnostics extends LitElement {
  static override properties = {
    errors: { attribute: false },
    warnings: { attribute: false },
  };

  static override styles = [
    themeStyles,
    css`
    :host { display: block; }
    .wrap { padding: 12px 24px 0; font-size: 13px; }
    @media (max-width: 899px) { .wrap { padding: 12px 16px 0; } }
    ul { margin: 0.25rem 0; padding-left: 1.25rem; }
    .errors { border: 1px solid var(--_error-border); border-left-width: 3px; background: var(--_error-bg); color: var(--_error-fg); padding: 8px 12px; border-radius: var(--_radius); }
    .warnings { position: relative; color: var(--_warning-fg); font-size: 12px; }
    :host(.pill) .wrap { padding: 0; }
    summary {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 2px 10px; border: 1px solid var(--_border); border-radius: 999px;
      list-style: none; line-height: 1.35;
    }
    summary::-webkit-details-marker { display: none; }
    summary::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--_stale); }
    summary:hover { border-color: var(--_muted); }
    summary:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
    .warnings[open] ul {
      position: absolute; z-index: 5; top: calc(100% + 6px); left: 0;
      width: max-content; max-width: min(520px, 80vw); max-height: 50vh; overflow: auto;
      margin: 0; padding: 8px 12px 8px 28px; color: var(--_fg);
      background: var(--_surface); border: 1px solid var(--_border); border-radius: var(--_radius);
    }
    summary { cursor: pointer; }
    li + li { margin-top: 4px; }
    code { font-family: inherit; font-weight: 600; }
  `,
  ];

  declare errors: Diagnostic[];
  declare warnings: Diagnostic[];

  constructor() {
    super();
    this.errors = [];
    this.warnings = [];
  }

  private item(d: Diagnostic) {
    return html`<li data-code=${d.code}><code>${d.code}</code> ${d.message} (line ${d.line})</li>`;
  }

  override render() {
    const { errors, warnings } = this;
    if (errors.length === 0 && warnings.length === 0) return nothing;
    return html`<div class="wrap">
      ${
        errors.length > 0
          ? html`<div class="errors" role="alert">
              <strong>${errors.length} ${errors.length === 1 ? 'error' : 'errors'}</strong>
              <ul>${errors.map((d) => this.item(d))}</ul>
            </div>`
          : nothing
      }
      ${
        warnings.length > 0
          ? html`<details class="warnings" data-warnings>
              <summary>${warnings.length} ${warnings.length === 1 ? 'warning' : 'warnings'}</summary>
              <ul>${warnings.map((d) => this.item(d))}</ul>
            </details>`
          : nothing
      }
    </div>`;
  }
}

if (!customElements.get('boardy-diagnostics')) {
  customElements.define('boardy-diagnostics', BoardyDiagnostics);
}

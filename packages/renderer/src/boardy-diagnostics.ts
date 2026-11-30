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
    ul { margin: 0.25rem 0; padding-left: 1.25rem; }
    .errors { border: 1px solid var(--_error-border); background: var(--_error-bg); color: var(--_error-fg); padding: 0.5rem 0.75rem; border-radius: 4px; }
    .warnings { margin-top: 0.5rem; color: var(--_warning-fg); }
    summary { cursor: pointer; }
    code { font-weight: 600; }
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
    return html`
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
    `;
  }
}

if (!customElements.get('boardy-diagnostics')) {
  customElements.define('boardy-diagnostics', BoardyDiagnostics);
}

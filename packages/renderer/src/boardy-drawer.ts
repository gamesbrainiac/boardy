/**
 * `<boardy-drawer>`: read-only task detail panel. Shows the task's fields, its body through the
 * safe markdown subset, the acceptance checklist and the log newest first. Lit templates only;
 * every piece of board text is a bound value, never markup.
 */
import type { Line, Task } from '@boardy/core';
import { css, html, LitElement, nothing } from 'lit';
import { renderMarkdown } from './markdown.js';

type LogEntry = Task['log'][number];

/** Body markdown of a task: everything after the field block minus the Acceptance and Log lists. */
export function taskBodyMarkdown(lines: readonly Line[], task: Task): string {
  const { body, acceptance, log } = task.span;
  const skip = [acceptance?.range, log?.range].filter((r) => r !== undefined);
  const out: string[] = [];
  for (let i = body.start; i < body.end; i++) {
    if (skip.some((r) => i >= r.start && i < r.end)) continue;
    out.push(lines[i]?.text ?? '');
  }
  return out.join('\n');
}

/** Log entries newest first; ties keep the later source line first. Does not mutate. */
export function logNewestFirst(entries: readonly LogEntry[]): LogEntry[] {
  const time = (e: LogEntry) => {
    const t = Date.parse(e.timestamp);
    return Number.isNaN(t) ? Number.NEGATIVE_INFINITY : t;
  };
  return [...entries].sort((a, b) => time(b) - time(a) || b.line - a.line);
}

const drawerStyles = css`
  :host {
    display: block;
  }
  .drawer {
    border: 1px solid var(--boardy-border, light-dark(#d1d9e0, #3c3c3c));
    border-radius: var(--boardy-radius, 6px);
    padding: var(--boardy-space, 8px) calc(2 * var(--boardy-space, 8px));
    margin: var(--boardy-space, 8px);
    overflow-wrap: anywhere;
  }
  .drawer-header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--boardy-space, 8px);
  }
  h3 {
    margin: 0;
  }
  .drawer-id {
    color: var(--boardy-muted, light-dark(#59636e, #9da5ae));
    margin-right: 4px;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 2px var(--boardy-space, 8px);
  }
  dt {
    color: var(--boardy-muted, light-dark(#59636e, #9da5ae));
  }
  dd {
    margin: 0;
  }
  pre {
    overflow-x: auto;
    padding: var(--boardy-space, 8px);
    background: var(--boardy-card-bg, light-dark(#f6f8fa, #252526));
  }
  .img-placeholder {
    display: inline-block;
    border: 1px dashed var(--boardy-border, light-dark(#d1d9e0, #3c3c3c));
    padding: 0 4px;
    color: var(--boardy-muted, light-dark(#59636e, #9da5ae));
  }
  .acceptance,
  .log {
    padding-left: 0;
    list-style: none;
  }
  .check {
    display: inline-block;
    width: 1.5em;
  }
  time {
    color: var(--boardy-muted, light-dark(#59636e, #9da5ae));
  }
  a {
    color: var(--boardy-accent, light-dark(#0969da, #4da3ff));
  }
`;

function fields(task: Task) {
  const rows: [string, string | undefined][] = [
    ['Status', task.status],
    ['Agent', task.agent],
    ['Lease', task.lease],
    ['Priority', task.priority],
    ['Group', task.group],
    ['Depends', task.depends.join(', ') || undefined],
    ['Tags', task.tags.join(', ') || undefined],
    ['Created', task.created],
    ['Updated', task.updated],
    ...task.unknownFields.map((f): [string, string] => [f.key, f.value]),
  ];
  return html`<dl data-drawer-fields>
    ${rows.map(([k, v]) => (v === undefined ? nothing : html`<dt>${k}</dt><dd>${v}</dd>`))}
  </dl>`;
}

export class BoardyDrawer extends LitElement {
  static override properties = {
    task: { attribute: false },
    lines: { attribute: false },
  };

  static override styles = [drawerStyles];

  declare task: Task | undefined;
  declare lines: readonly Line[];

  constructor() {
    super();
    this.lines = [];
  }

  private close(): void {
    this.dispatchEvent(new Event('drawer-close'));
  }

  private onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') this.close();
  }

  override render() {
    const task = this.task;
    if (task === undefined) return nothing;
    const body = taskBodyMarkdown(this.lines, task);
    const log = logNewestFirst(task.log);
    return html`<aside
      class="drawer"
      data-drawer=${task.id}
      aria-labelledby="drawer-title"
      @keydown=${this.onKeydown}
    >
      <div class="drawer-header">
        <h3 id="drawer-title"><span class="drawer-id">${task.id}</span>${task.title}</h3>
        <button type="button" data-drawer-close aria-label="Close details" @click=${this.close}>
          ×
        </button>
      </div>
      ${fields(task)}
      <div class="body" data-drawer-body>${renderMarkdown(body)}</div>
      ${
        task.acceptance.length === 0
          ? nothing
          : html`<h4>Acceptance</h4>
            <ul class="acceptance" data-drawer-acceptance>
              ${task.acceptance.map(
                (a) =>
                  html`<li data-checked=${a.checked}>
                    <span class="check" role="img" aria-label=${a.checked ? 'Done' : 'Not done'}
                      >${a.checked ? '☑' : '☐'}</span
                    >${a.text}
                  </li>`,
              )}
            </ul>`
      }
      ${
        log.length === 0
          ? nothing
          : html`<h4>Log</h4>
            <ol class="log" data-drawer-log>
              ${log.map(
                (e) =>
                  html`<li data-log-entry>
                    <time datetime=${e.timestamp}>${e.timestamp}</time> <strong>${e.agent}</strong>:
                    ${e.message}
                  </li>`,
              )}
            </ol>`
      }
    </aside>`;
  }
}

if (!customElements.get('boardy-drawer')) {
  customElements.define('boardy-drawer', BoardyDrawer);
}

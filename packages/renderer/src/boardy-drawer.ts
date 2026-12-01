/**
 * `<boardy-drawer>`: read-only task detail panel. Shows the task's fields, its body through the
 * safe markdown subset, the acceptance checklist and the log newest first. Lit templates only;
 * every piece of board text is a bound value, never markup.
 */
import type { Line, Task } from '@boardy/core';
import { css, html, LitElement, nothing } from 'lit';
import { renderMarkdown } from './markdown.js';
import { themeStyles } from './theme.js';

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

/** `2026-11-30T21:04:00Z` reads as `2026-11-30 21:04 UTC`; anything else is shown as written. */
export function shortTime(ts: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?Z$/.exec(ts);
  return m ? `${m[1]} ${m[2]} UTC` : ts;
}

const drawerStyles = css`
  :host {
    display: block;
    color: var(--_fg);
    font-family: var(--_font-family);
    font-size: var(--_font-size);
  }
  .drawer {
    position: fixed;
    z-index: 10;
    inset: 0 0 0 auto;
    box-sizing: border-box;
    width: min(440px, 100vw);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 20px 24px 32px;
    background: var(--_surface);
    border-left: 1px solid var(--_border);
    box-shadow: -12px 0 32px -8px rgb(0 0 0 / 0.28);
    line-height: 1.55;
    overflow-wrap: anywhere;
    animation: slide-in 160ms ease-out;
  }
  .drawer:focus {
    outline: none;
  }
  .drawer:focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: -2px;
  }
  @keyframes slide-in {
    from {
      transform: translateX(32px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .drawer {
      animation: none;
    }
  }
  @media (max-width: 899px) {
    .drawer {
      width: 100vw;
      border-left: 0;
      padding: 16px;
    }
  }
  .drawer-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 16px;
  }
  h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.35;
  }
  .drawer-id {
    display: block;
    margin-bottom: 2px;
    font-size: 12px;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  .close {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    margin: -4px -8px 0 0;
    padding: 0;
    border: 0;
    border-radius: var(--_radius);
    background: transparent;
    color: var(--_muted);
    font: inherit;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
  }
  .close:hover {
    color: var(--_fg);
    background: color-mix(in srgb, var(--_muted) 14%, transparent);
  }
  .close:focus-visible {
    outline: 2px solid var(--_accent);
    outline-offset: 2px;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px 16px;
    margin: 0 0 20px;
    font-size: 12px;
    line-height: 1.35;
  }
  dt {
    color: var(--_muted);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  h4 {
    margin: 24px 0 8px;
    font-size: 13px;
    font-weight: 600;
  }
  .body:not(:empty) {
    padding-top: 16px;
    border-top: 1px solid var(--_border);
  }
  .body > :first-child {
    margin-top: 0;
  }
  code,
  pre {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
  }
  :not(pre) > code {
    padding: 1px 4px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--_muted) 14%, transparent);
  }
  pre {
    overflow-x: auto;
    padding: 10px 12px;
    border: 1px solid var(--_border);
    border-radius: var(--_radius);
    background: var(--_bg);
    line-height: 1.45;
  }
  .img-placeholder {
    display: inline-block;
    border: 1px dashed var(--_border);
    padding: 0 4px;
    color: var(--_muted);
  }
  .acceptance,
  .log {
    margin: 0;
    padding-left: 0;
    list-style: none;
  }
  .acceptance li {
    display: flex;
    gap: 8px;
  }
  .check {
    flex: none;
    width: 1.2em;
    color: var(--_muted);
  }
  li[data-checked='true'] .check {
    color: var(--_ready);
  }
  .log li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0 10px;
    padding: 6px 0;
    border-top: 1px solid var(--_border);
    font-size: 12px;
    line-height: 1.45;
  }
  .log li:first-child {
    border-top: 0;
  }
  .log-meta {
    display: flex;
    gap: 8px;
    color: var(--_muted);
    font-variant-numeric: tabular-nums;
  }
  .log-agent {
    color: var(--_fg);
    font-weight: 600;
  }
  .log-message {
    grid-column: 1 / -1;
  }
  time {
    color: var(--_muted);
  }
  a {
    color: var(--_accent);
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

  static override styles = [themeStyles, drawerStyles];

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
      tabindex="-1"
      @keydown=${this.onKeydown}
    >
      <div class="drawer-header">
        <h3 id="drawer-title"><span class="drawer-id">${task.id}</span>${task.title}</h3>
        <button type="button" class="close" data-drawer-close aria-label="Close details" title="Close (Escape)" @click=${this.close}>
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
                    <span class="log-meta"><time datetime=${e.timestamp} title=${e.timestamp}>${shortTime(e.timestamp)}</time>
                    <span class="log-agent">${e.agent}</span></span>
                    <span class="log-message">${e.message}</span>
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

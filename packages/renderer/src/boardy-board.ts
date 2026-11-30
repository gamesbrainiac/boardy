import type { Board } from '@boardy/core';
import { html, LitElement, nothing } from 'lit';
import { boardStyles, renderColumns } from './board-view.js';
import { emptyState, splitDiagnostics } from './boardy-diagnostics.js';
import { renderRoster, rosterStyles } from './boardy-roster.js';
import { ClockController } from './clock.js';
import { toRoster } from './roster-model.js';
import { resolveBoard, toViewModel } from './view-model.js';
import './boardy-diagnostics.js';
import './boardy-drawer.js';

/**
 * Placeholder `<boardy-board>` element. Real rendering arrives in later changes.
 * Uses static properties rather than decorators, so no experimentalDecorators flag is needed.
 */
export class BoardyBoard extends LitElement {
  static override properties = {
    source: { type: String },
    board: { attribute: false },
    now: { attribute: false },
    uri: { type: String },
    openTaskId: { state: true },
  };

  static override styles = [boardStyles, rosterStyles];

  declare source: string;
  /** Parsed model; takes precedence over `source`. */
  declare board: Board | undefined;
  /** Clock override for derived states. */
  declare now: Date | string | undefined;
  /** Document uri of the source, echoed in reveal events. */
  declare uri: string | undefined;
  /** Task whose detail drawer is open. */
  declare openTaskId: string | undefined;

  constructor() {
    super();
    this.source = '';
    new ClockController(this, () => this.now === undefined);
    this.addEventListener('click', (e) => this.activateCard(e));
    this.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.activateCard(e);
    });
  }

  /** Opens the drawer for the card an event came from; controls inside a card keep their own role. */
  private activateCard(e: Event): void {
    for (const node of e.composedPath()) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches('button, a, [data-drawer]')) return;
      const id = node.dataset.taskId;
      if (id !== undefined) {
        this.openTaskId = id;
        return;
      }
    }
  }

  private reveal(taskId: string, line: number): void {
    const detail = this.uri === undefined ? { taskId, line } : { taskId, line, uri: this.uri };
    this.dispatchEvent(new CustomEvent('boardy-reveal', { detail, bubbles: true, composed: true }));
  }

  override render() {
    const model = resolveBoard({ source: this.source, board: this.board });
    const { errors, warnings } = splitDiagnostics(model, new Date(this.now ?? Date.now()));
    const vm = toViewModel(model, new Date(this.now ?? Date.now()));
    return html`<boardy-diagnostics .errors=${errors} .warnings=${warnings}></boardy-diagnostics>
      <h2>${vm.header.title}</h2>
      ${renderColumns(vm, model, (card) => this.reveal(card.id, card.line))}
      ${renderRoster(toRoster(model, vm))}
      <boardy-drawer
        .task=${model.tasks.find((t) => t.id === this.openTaskId)}
        .lines=${model.cst.lines}
        @drawer-close=${() => {
          this.openTaskId = undefined;
        }}
      ></boardy-drawer>
      ${model.tasks.length === 0 ? emptyState() : nothing}`;
  }
}

if (!customElements.get('boardy-board')) {
  customElements.define('boardy-board', BoardyBoard);
}

import type { Board } from '@boardy/core';
import { html, LitElement, nothing } from 'lit';
import { boardStyles, renderColumns, tabStopId } from './board-view.js';
import { emptyState, splitDiagnostics } from './boardy-diagnostics.js';
import { renderRoster, rosterStyles } from './boardy-roster.js';
import { ClockController } from './clock.js';
import { toRoster } from './roster-model.js';
import { themeStyles } from './theme.js';
import { resolveBoard, toViewModel } from './view-model.js';
import './boardy-diagnostics.js';
import type { BoardyDrawer } from './boardy-drawer.js';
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
    tabStop: { state: true },
  };

  static override styles = [themeStyles, boardStyles, rosterStyles];

  declare source: string;
  /** Parsed model; takes precedence over `source`. */
  declare board: Board | undefined;
  /** Clock override for derived states. */
  declare now: Date | string | undefined;
  /** Document uri of the source, echoed in reveal events. */
  declare uri: string | undefined;
  /** Task whose detail drawer is open. */
  declare openTaskId: string | undefined;
  /** Card currently in the roving tab order. */
  declare tabStop: string | undefined;
  /** Task whose card should regain focus after the drawer closes. */
  private returnFocusId: string | undefined;
  private focusDrawer = false;

  constructor() {
    super();
    this.source = '';
    new ClockController(this, () => this.now === undefined);
    this.addEventListener('click', (e) => this.activateCard(e));
    this.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.activateCard(e);
      else if (e.key === 'Escape') this.closeDrawer();
      else this.navigate(e);
    });
    this.addEventListener('focusin', (e) => {
      const id = (e.composedPath()[0] as HTMLElement | undefined)?.dataset?.taskId;
      if (id !== undefined && id !== this.tabStop) this.tabStop = id;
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
        this.returnFocusId = id;
        this.focusDrawer = true;
        return;
      }
    }
  }

  private closeDrawer(): void {
    if (this.openTaskId === undefined) return;
    this.returnFocusId = this.openTaskId;
    this.openTaskId = undefined;
  }

  /** Arrow keys on a focused card: Up/Down within its column, Left/Right to the adjacent column. */
  private navigate(e: KeyboardEvent): void {
    const key = e.key;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    const target = e.composedPath()[0];
    if (!(target instanceof HTMLElement) || target.dataset.taskId === undefined) return;
    const columns = [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[data-column-id]') ?? [])];
    const lists = columns.map((c) => [...c.querySelectorAll<HTMLElement>('[data-task-id]')]);
    const col = lists.findIndex((l) => l.includes(target));
    if (col < 0) return;
    const list = lists[col] ?? [];
    const i = list.indexOf(target);
    let next: HTMLElement | undefined;
    if (key === 'ArrowUp') next = list[Math.max(0, i - 1)];
    else if (key === 'ArrowDown') next = list[Math.min(list.length - 1, i + 1)];
    else {
      const step = key === 'ArrowRight' ? 1 : -1;
      for (let c = col + step; c >= 0 && c < lists.length; c += step) {
        if ((lists[c]?.length ?? 0) > 0) {
          next = lists[c]?.[0];
          break;
        }
      }
    }
    e.preventDefault();
    if (next && next !== target) next.focus();
  }

  private reveal(taskId: string, line: number): void {
    const detail = this.uri === undefined ? { taskId, line } : { taskId, line, uri: this.uri };
    this.dispatchEvent(new CustomEvent('boardy-reveal', { detail, bubbles: true, composed: true }));
  }

  /** Focus target (task id and the control inside its card) to restore after the next render. */
  private focusTarget: { id: string; control: string | null } | undefined;

  override willUpdate(): void {
    // A task that disappeared closes its drawer and is forgotten, so it cannot reopen later.
    if (this.openTaskId !== undefined) {
      const model = resolveBoard({ source: this.source, board: this.board });
      if (!model.tasks.some((t) => t.id === this.openTaskId)) this.openTaskId = undefined;
    }
    // A card that changes column is a new node; remember focus by task id to restore it.
    const active = this.shadowRoot?.activeElement;
    const card = active?.closest('[data-task-id]');
    const id = card?.getAttribute('data-task-id');
    this.focusTarget =
      active instanceof HTMLElement && id
        ? { id, control: active === card ? null : active.className }
        : undefined;
  }

  override updated(): void {
    if (this.focusDrawer && this.openTaskId !== undefined) {
      this.focusDrawer = false;
      const drawer = this.shadowRoot?.querySelector<BoardyDrawer>('boardy-drawer');
      void drawer?.updateComplete.then(() =>
        drawer.shadowRoot?.querySelector<HTMLElement>('[data-drawer]')?.focus(),
      );
      this.focusTarget = undefined;
      return;
    }
    const returnId = this.returnFocusId;
    if (this.openTaskId === undefined && returnId !== undefined) {
      this.returnFocusId = undefined;
      this.focusTarget = { id: returnId, control: null };
    }
    const target = this.focusTarget;
    this.focusTarget = undefined;
    if (target === undefined) return;
    const card = [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[data-task-id]') ?? [])].find(
      (el) => el.dataset.taskId === target.id,
    );
    const el =
      target.control === null ? card : card?.querySelector<HTMLElement>(`.${target.control}`);
    if (el && this.shadowRoot?.activeElement !== el) el.focus({ preventScroll: true });
  }

  override render() {
    const model = resolveBoard({ source: this.source, board: this.board });
    const { errors, warnings } = splitDiagnostics(model, new Date(this.now ?? Date.now()));
    const vm = toViewModel(model, new Date(this.now ?? Date.now()));
    return html`<boardy-diagnostics .errors=${errors} .warnings=${warnings}></boardy-diagnostics>
      <h2>${vm.header.title}</h2>
      ${renderColumns(vm, model, (card) => this.reveal(card.id, card.line), tabStopId(vm, this.tabStop))}
      ${renderRoster(toRoster(model, vm))}
      <boardy-drawer
        .task=${model.tasks.find((t) => t.id === this.openTaskId)}
        .lines=${model.cst.lines}
        @drawer-close=${() => this.closeDrawer()}
      ></boardy-drawer>
      ${model.tasks.length === 0 ? emptyState() : nothing}`;
  }
}

if (!customElements.get('boardy-board')) {
  customElements.define('boardy-board', BoardyBoard);
}

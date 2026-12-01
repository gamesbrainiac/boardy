import type { Board, DerivedState } from '@boardy/core';
import { html, LitElement, nothing } from 'lit';
import {
  boardStyles,
  renderColumns,
  renderLaneControl,
  renderSummary,
  sharedStyles,
  tabStopId,
  tabStyles,
} from './board-view.js';
import { emptyState, splitDiagnostics } from './boardy-diagnostics.js';
import { renderRoster, rosterStyles } from './boardy-roster.js';
import { ClockController } from './clock.js';
import { toRoster } from './roster-model.js';
import { type LaneBy, normalizeLaneBy } from './swimlanes.js';
import { themeStyles } from './theme.js';
import { resolveBoard, toViewModel } from './view-model.js';
import './boardy-diagnostics.js';
import './boardy-graph.js';
import './boardy-timeline.js';
import type { BoardyDrawer } from './boardy-drawer.js';
import './boardy-drawer.js';

export const VIEWS = ['board', 'timeline', 'graph'] as const;
export type View = (typeof VIEWS)[number];
const VIEW_LABELS: Record<View, string> = { board: 'Board', timeline: 'Timeline', graph: 'Graph' };

/** Unknown values fall back to the board view. */
export function normalizeView(v: unknown): View {
  return VIEWS.find((x) => x === v) ?? 'board';
}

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
    view: { type: String, reflect: true },
    openTaskId: { state: true },
    tabStop: { state: true },
    laneBy: { state: true },
    replayCounts: { state: true },
  };

  static override styles = [themeStyles, sharedStyles, boardStyles, rosterStyles, tabStyles];

  declare source: string;
  /** Parsed model; takes precedence over `source`. */
  declare board: Board | undefined;
  /** Clock override for derived states. */
  declare now: Date | string | undefined;
  /** Document uri of the source, echoed in reveal events. */
  declare uri: string | undefined;
  /** Active view: board | timeline | graph. */
  declare view: string;
  /** Task whose detail drawer is open. */
  declare openTaskId: string | undefined;
  /** Card currently in the roving tab order. */
  declare tabStop: string | undefined;
  /** Swimlane grouping of the board view; defaults to none. */
  declare laneBy: LaneBy;
  /** Task whose card should regain focus after the drawer closes. */
  /** Replayed state counts while the graph is in replay mode; undefined when live. */
  declare replayCounts: Record<DerivedState, number> | undefined;
  private returnFocusId: string | undefined;
  private focusDrawer = false;

  constructor() {
    super();
    this.source = '';
    this.view = 'board';
    this.laneBy = 'none';
    new ClockController(this, () => this.now === undefined);
    this.addEventListener('boardy-replay-counts', (e) => {
      this.replayCounts = (e as CustomEvent<Record<DerivedState, number> | undefined>).detail;
    });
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
      if (!(node instanceof Element)) continue;
      if (node.matches('button, a, [data-drawer]')) return;
      const id = (node as HTMLElement).dataset.taskId;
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

  /**
   * Keyboard model for cards. There is one tab stop for the whole board (roving tabindex), shared
   * across lanes. Arrow keys never leave the current lane: Up/Down move within a column, Left/Right
   * to the adjacent non-empty column. PageUp/PageDown move between lanes, landing on the first card
   * of the same column in the nearest non-empty lane in that direction, or on the first card of
   * that lane when the column is empty there. Without lanes the whole board is a single scope.
   */
  private navigate(e: KeyboardEvent): void {
    const key = e.key;
    const target = e.composedPath()[0];
    if (!(target instanceof HTMLElement) || target.dataset.taskId === undefined) return;
    if (key === 'PageUp' || key === 'PageDown') {
      this.navigateLane(e, target, key === 'PageDown' ? 1 : -1);
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    const scope = target.closest('[data-lane]') ?? this.shadowRoot;
    const columns = [...(scope?.querySelectorAll<HTMLElement>('[data-column-id]') ?? [])];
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

  private navigateLane(e: KeyboardEvent, target: HTMLElement, step: number): void {
    const lanes = [...(this.shadowRoot?.querySelectorAll<HTMLElement>('[data-lane]') ?? [])];
    const from = lanes.findIndex((l) => l.contains(target));
    if (from < 0) return;
    const columnId = target.closest<HTMLElement>('[data-column-id]')?.dataset.columnId;
    for (let i = from + step; i >= 0 && i < lanes.length; i += step) {
      const lane = lanes[i];
      const cards = [...(lane?.querySelectorAll<HTMLElement>('[data-task-id]') ?? [])];
      const same = cards.find(
        (c) => c.closest<HTMLElement>('[data-column-id]')?.dataset.columnId === columnId,
      );
      const next = same ?? cards[0];
      if (next) {
        e.preventDefault();
        next.focus();
        return;
      }
    }
  }

  private setLaneBy(by: LaneBy): void {
    this.laneBy = normalizeLaneBy(by);
  }

  /** Changes the view from the tab control and tells the host. */
  private selectView(view: View, focus = false): void {
    if (view === normalizeView(this.view)) return;
    this.view = view;
    this.dispatchEvent(
      new CustomEvent('boardy-view-change', { detail: { view }, bubbles: true, composed: true }),
    );
    if (focus) {
      void this.updateComplete.then(() =>
        this.shadowRoot?.querySelector<HTMLElement>(`[data-tab="${view}"]`)?.focus(),
      );
    }
  }

  private tabKeys(e: KeyboardEvent): void {
    const i = VIEWS.indexOf(normalizeView(this.view));
    let next: number;
    if (e.key === 'ArrowRight') next = (i + 1) % VIEWS.length;
    else if (e.key === 'ArrowLeft') next = (i + VIEWS.length - 1) % VIEWS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = VIEWS.length - 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    this.selectView(VIEWS[next] as View, true);
  }

  private renderTabs(active: View) {
    return html`<div class="tabs" role="tablist" aria-label="View" @keydown=${(e: KeyboardEvent) => this.tabKeys(e)}>
      ${VIEWS.map(
        (v) =>
          html`<button type="button" role="tab" class="tab" data-tab=${v} id=${`tab-${v}`} aria-selected=${v === active} aria-controls="view-panel" tabindex=${v === active ? 0 : -1} @click=${() => this.selectView(v)}>${VIEW_LABELS[v]}</button>`,
      )}
    </div>`;
  }

  private renderView(active: View, vm: ReturnType<typeof toViewModel>, model: Board) {
    if (active === 'timeline')
      return html`<boardy-timeline data-view="timeline" .board=${model} .now=${this.now}></boardy-timeline>`;
    if (active === 'graph')
      return html`<boardy-graph data-view="graph" .board=${model} .now=${this.now}></boardy-graph>`;
    return html`<div class="layout" data-view="board"><div class="lanes">${renderColumns(
      vm,
      model,
      (card) => this.reveal(card.id, card.line),
      tabStopId(vm, this.tabStop),
      normalizeLaneBy(this.laneBy),
    )}</div>${renderRoster(toRoster(model, vm))}</div>`;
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
    this.toggleAttribute('drawer-open', this.openTaskId !== undefined);
    // A card that changes column is a new node; remember focus by task id to restore it.
    const active = this.shadowRoot?.activeElement;
    const card = active?.closest('[data-task-id]');
    const id = card?.getAttribute('data-task-id');
    this.focusTarget =
      active instanceof HTMLElement && id
        ? { id, control: active === card ? null : active.className }
        : undefined;
  }

  private headerObserver: ResizeObserver | undefined;

  /** Publishes the sticky header's height as --_header-h so sticky content can sit below it. */
  override firstUpdated(): void {
    // Scroll does not bubble; a capturing listener on the shadow root sees every column row.
    this.shadowRoot?.addEventListener('scroll', this.markOverflow, true);
    const header = this.shadowRoot?.querySelector<HTMLElement>('.header');
    if (header === null || header === undefined || typeof ResizeObserver === 'undefined') return;
    this.headerObserver = new ResizeObserver(() =>
      this.style.setProperty('--_header-h', `${header.offsetHeight}px`),
    );
    this.headerObserver.observe(header);
  }

  /** Marks each column row that scrolls horizontally, by the side(s) with hidden content. */
  private markOverflow = (): void => {
    for (const row of this.shadowRoot?.querySelectorAll<HTMLElement>('.board') ?? []) {
      const max = row.scrollWidth - row.clientWidth;
      const start = row.scrollLeft > 1;
      const end = max - row.scrollLeft > 1;
      const value = start && end ? 'both' : start ? 'start' : end ? 'end' : undefined;
      if (value === undefined) row.removeAttribute('data-overflow');
      else if (row.dataset.overflow !== value) row.dataset.overflow = value;
    }
  };

  override disconnectedCallback(): void {
    window.removeEventListener('resize', this.markOverflow);
    super.disconnectedCallback();
    this.headerObserver?.disconnect();
    this.headerObserver = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this.markOverflow);
    if (this.hasUpdated && this.headerObserver === undefined) this.firstUpdated();
  }

  override updated(): void {
    this.markOverflow();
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
    const active = normalizeView(this.view);
    const rc = active === 'graph' ? this.replayCounts : undefined;
    const header = rc
      ? (() => {
          const total = vm.header.progress.total;
          const done = rc.done;
          return {
            ...vm.header,
            counts: rc,
            progress: { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) },
          };
        })()
      : vm.header;
    return html`<boardy-diagnostics .errors=${errors} .warnings=${[]}></boardy-diagnostics>
      <header class="header">
        <div class="header-row">
          <div class="title-group">
            <h2 class="title">${vm.header.title}</h2>
            ${rc ? html`<span class="replaying" data-replaying>Replaying</span>` : nothing}
            <boardy-diagnostics class="pill" .errors=${[]} .warnings=${warnings}></boardy-diagnostics>
          </div>
          ${renderSummary(header)}
        </div>
        <div class="toolbar">
          ${this.renderTabs(active)}
          ${
            active === 'board'
              ? renderLaneControl(normalizeLaneBy(this.laneBy), (by) => this.setLaneBy(by))
              : nothing
          }
        </div>
      </header>
      <div class="content" id="view-panel" role="tabpanel" aria-labelledby=${`tab-${active}`}>
        ${model.tasks.length === 0 ? emptyState() : nothing}${this.renderView(active, vm, model)}
      </div>
      <boardy-drawer
        .task=${model.tasks.find((t) => t.id === this.openTaskId)}
        .lines=${model.cst.lines}
        @drawer-close=${() => this.closeDrawer()}
      ></boardy-drawer>`;
  }
}

if (!customElements.get('boardy-board')) {
  customElements.define('boardy-board', BoardyBoard);
}

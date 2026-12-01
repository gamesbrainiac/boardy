import { type Board, type BoardHistory, derive, history } from '@boardy/core';
import { css, html, LitElement, nothing, svg } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { chipColorRef } from './agent-chip.js';
import { sharedStyles } from './board-view.js';
import {
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  type GraphEdge,
  type GraphLayout,
  type GraphNode,
  layoutGraph,
} from './graph-layout.js';
import { ReplayController, type ReplaySpeed } from './replay-controller.js';
import { replayLayout } from './replay-model.js';
import { resolveBoard } from './view-model.js';

const TITLE_MAX = 30;
const SPEEDS: readonly ReplaySpeed[] = [1, 2, 4];
const BEFORE_HISTORY = 'finished before history began';
/** The live region announces only when paused, or on every Nth step while playing. */
const ANNOUNCE_EVERY = 5;

interface ViewNode extends Omit<GraphNode, 'state'> {
  state: string;
  agent?: string | undefined;
  beforeHistory?: boolean;
}

const NO_HISTORY: BoardHistory = { events: [], unknown: new Set() };

/** Dependency graph view: layered SVG, critical path highlight, keyboard roving focus. */
export class BoardyGraph extends LitElement {
  static override properties = {
    board: { attribute: false },
    now: { attribute: false },
    tabStop: { state: true },
  };

  static override styles = [
    sharedStyles,
    css`
      :host {
        display: block;
        overflow: auto;
      }
      svg {
        display: block;
        font-family: var(--_font-family);
        font-size: 12px;
      }
      .edge {
        fill: none;
        stroke: var(--_muted);
        stroke-width: 1.25;
        opacity: 0.7;
      }
      .edge.cycle {
        stroke: var(--_stale);
        stroke-dasharray: 5 4;
        opacity: 1;
      }
      .edge.critical {
        stroke: var(--_critical);
        stroke-width: 2;
        opacity: 1;
      }
      .arrow {
        fill: var(--_muted);
      }
      .arrow.cycle {
        fill: var(--_stale);
      }
      .arrow.critical {
        fill: var(--_critical);
      }
      .node {
        cursor: pointer;
        outline: none;
      }
      .box {
        fill: var(--_surface);
        stroke: var(--_border);
        stroke-width: 1;
      }
      .rail {
        fill: var(--_s, var(--_muted));
      }
      .node text {
        fill: var(--_fg);
      }
      .node .id {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .node .title {
        fill: var(--_muted);
      }
      .backing {
        fill: var(--_bg);
      }
      .node.state-done .face {
        opacity: 0.55;
      }
      .node.agent.state-claimed .box {
        stroke: var(--_agent);
        stroke-width: 2;
      }
      .node.critical .box {
        stroke: var(--_critical);
        stroke-width: 2;
      }
      .ring {
        fill: none;
        stroke: var(--_accent);
        stroke-width: 2;
        visibility: hidden;
      }
      .node:focus-visible .ring {
        visibility: visible;
      }

      .node.state-not-started .face {
        opacity: 0.4;
      }
      .node.state-not-started .box {
        stroke-dasharray: 4 3;
      }
      .node .tag {
        font-size: 9px;
        text-anchor: end;
      }
      .replaying .box,
      .replaying .rail,
      .replaying .face {
        transition:
          fill 200ms,
          stroke 200ms,
          opacity 200ms;
      }
      @media (prefers-reduced-motion: reduce) {
        .replaying .box,
        .replaying .rail,
        .replaying .face {
          transition: none;
        }
      }
      .replay-bar {
        position: sticky;
        left: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
        padding: 6px 8px;
        font-family: var(--_font-family);
        font-size: 12px;
        color: var(--_fg);
      }
      .replay-bar button {
        font: inherit;
        color: var(--_fg);
        background: var(--_surface);
        border: 1px solid var(--_border);
        border-radius: 4px;
        padding: 3px 9px;
        cursor: pointer;
      }
      .replay-bar button[aria-checked='true'] {
        border-color: var(--_accent);
        color: var(--_accent);
        font-weight: 600;
      }
      .replay-bar button:focus-visible,
      .slider:focus-visible {
        outline: 2px solid var(--_accent);
        outline-offset: 2px;
      }
      .replay-controls {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
        flex: 1;
      }
      .speeds {
        display: flex;
        gap: 2px;
      }
      .slider {
        position: relative;
        flex: 1;
        min-width: 140px;
        height: 20px;
        cursor: pointer;
        touch-action: none;
        background: linear-gradient(var(--_accent), var(--_accent)) 0 8px / var(--_p, 0%) 4px
          no-repeat;
      }
      .slider::before {
        content: '';
        position: absolute;
        inset: 8px 0 auto;
        height: 4px;
        border-radius: 2px;
        background: var(--_border);
        z-index: -1;
      }
      .slider::after {
        content: '';
        position: absolute;
        top: 4px;
        left: calc(var(--_p, 0%) - 6px);
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: var(--_accent);
      }
      .readout {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        font-variant-numeric: tabular-nums;
        color: var(--_fg);
      }
      .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    `,
  ];

  declare board: Board | undefined;
  declare now: Date | string | undefined;
  declare tabStop: string | undefined;

  private readonly replay = new ReplayController(this, NO_HISTORY);
  private liveText = '';
  private focusAfter: string | undefined;
  private dragging = false;
  private layout: GraphLayout = { nodes: [], edges: [], width: 0, height: 0 };
  private titles = new Map<string, string>();
  private agents = new Map<string, string | undefined>();

  private move(e: KeyboardEvent, node: ViewNode): void {
    const nodes = this.layout.nodes;
    const i = nodes.findIndex((n) => n.id === node.id);
    let next: GraphNode | undefined;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight')
      next = nodes[Math.min(nodes.length - 1, i + 1)];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = nodes[Math.max(0, i - 1)];
    else if (e.key === ' ') {
      e.preventDefault();
      e.target?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      return;
    } else return;
    e.preventDefault();
    if (!next) return;
    this.tabStop = next.id;
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector<SVGElement>(`[data-task-id="${next.id}"]`)?.focus(),
    );
  }

  private edgePath(edge: GraphEdge, byId: Map<string, ViewNode>): string {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b) return '';
    const x1 = a.x + GRAPH_NODE_WIDTH;
    const y1 = a.y + GRAPH_NODE_HEIGHT / 2;
    const x2 = b.x;
    const y2 = b.y + GRAPH_NODE_HEIGHT / 2;
    const dx = Math.max(24, Math.abs(x2 - x1) / 2);
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  }

  private renderNode(node: ViewNode, stop: string | undefined) {
    const title = this.titles.get(node.id) ?? '';
    const shown = title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title;
    const label = `${node.id} ${title}, ${node.state.replace('-', ' ')}${node.beforeHistory ? `, ${BEFORE_HISTORY}` : ''}${node.critical ? ', on critical path' : ''}`;
    const agent = node.state === 'claimed' ? (node.agent ?? this.agents.get(node.id)) : undefined;
    return svg`<g class="node state-${node.state}${node.critical ? ' critical' : ''}${agent === undefined ? '' : ' agent'}" role="button"
      data-tone=${node.state} data-state=${node.state} data-agent=${agent ?? nothing} ${ref(chipColorRef(agent))}
      tabindex=${node.id === stop ? 0 : -1} aria-label=${label}
      data-task-id=${node.id} data-layer=${node.layer} data-critical=${node.critical}
      transform="translate(${node.x},${node.y})"
      @keydown=${(e: KeyboardEvent) => this.move(e, node)}>
      <rect class="ring" x="-4" y="-4" width=${GRAPH_NODE_WIDTH + 8} height=${GRAPH_NODE_HEIGHT + 8} rx="9"></rect>
      <rect class="backing" width=${GRAPH_NODE_WIDTH} height=${GRAPH_NODE_HEIGHT} rx="5"></rect>
      <g class="face">
        <rect class="box" width=${GRAPH_NODE_WIDTH} height=${GRAPH_NODE_HEIGHT} rx="5"></rect>
        <rect class="rail" x="1" y="1" width="3" height=${GRAPH_NODE_HEIGHT - 2} rx="1.5"></rect>
        <text class="id" x="12" y="15">${node.id}</text>
        <text class="title" x="12" y="29">${shown}</text>
        ${node.beforeHistory ? svg`<text class="tag" x=${GRAPH_NODE_WIDTH - 8} y="15">${BEFORE_HISTORY}</text>` : nothing}
      </g>
    </g>`;
  }

  override willUpdate(changed: Map<PropertyKey, unknown>): void {
    // Live board updates keep replay mode on: the history is recomputed and the step clamped.
    if (changed.has('board'))
      this.replay.updateHistory(history(resolveBoard({ source: '', board: this.board })));
  }

  private replayNodes: ViewNode[] = [];
  private lastReplayKey = '';

  /** Tells the host board the replayed state counts (undefined outside replay) for its header. */
  private publishReplay(nodes: ViewNode[] | undefined): void {
    let counts: Record<string, number> | undefined;
    if (nodes) {
      counts = { ready: 0, claimed: 0, blocked: 0, stale: 0, done: 0, idle: 0 };
      for (const n of nodes) {
        const k = n.state === 'not-started' ? 'idle' : n.state === 'review' ? 'claimed' : n.state;
        counts[k] = (counts[k] ?? 0) + 1;
      }
    }
    const key = JSON.stringify(counts ?? null);
    if (key === this.lastReplayKey) return;
    this.lastReplayKey = key;
    this.dispatchEvent(
      new CustomEvent('boardy-replay-counts', { detail: counts, bubbles: true, composed: true }),
    );
  }

  override updated(): void {
    this.publishReplay(this.replay.active ? this.replayNodes : undefined);
    const target = this.focusAfter;
    this.focusAfter = undefined;
    if (target !== undefined)
      this.shadowRoot?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }

  private enterReplay(): void {
    this.focusAfter = '[data-replay="play"]';
    this.replay.enter();
  }

  private exitReplay(): void {
    this.focusAfter = '[data-replay-start]';
    this.replay.exit();
  }

  private toolbarKey(e: KeyboardEvent): void {
    const r = this.replay;
    if (e.key === ' ') {
      if ((e.target as Element).getAttribute?.('role') === 'radio') return;
      r.toggle();
    } else if (e.key === 'ArrowRight') r.stepForward();
    else if (e.key === 'ArrowLeft') r.stepBack();
    else return;
    e.preventDefault();
  }

  private sliderKey(e: KeyboardEvent): void {
    const r = this.replay;
    const to: Record<string, number> = {
      ArrowRight: r.step + 1,
      ArrowUp: r.step + 1,
      ArrowLeft: r.step - 1,
      ArrowDown: r.step - 1,
      Home: 0,
      End: r.total,
    };
    const n = to[e.key];
    if (n === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    r.seek(n);
  }

  private scrub(e: PointerEvent): void {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (rect.width > 0)
      this.replay.seek(((e.clientX - rect.left) / rect.width) * this.replay.total);
  }

  private readoutParts(): string[] {
    const r = this.replay;
    const parts = [`Step ${r.step} of ${r.total}`];
    if (r.event) parts.push(r.event.timestamp, r.description);
    return parts;
  }

  private humanTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const date = d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return `${date}, ${d.toISOString().slice(11, 16)} UTC`;
  }

  private renderReplayBar() {
    const r = this.replay;
    if (!r.active)
      return html`<div class="replay-bar"><button type="button" data-replay-start @click=${() => this.enterReplay()}>Replay</button></div>`;
    const parts = this.readoutParts();
    if (!r.playing || r.step % ANNOUNCE_EVERY === 0) this.liveText = parts.join(', ');
    const pct = r.total === 0 ? 0 : (r.step / r.total) * 100;
    const key = (e: KeyboardEvent) => this.toolbarKey(e);
    return html`<div class="replay-bar" data-replay-toolbar>
      <button type="button" data-replay-exit @click=${() => this.exitReplay()}>Exit replay</button>
      <div class="replay-controls" role="toolbar" aria-label="Replay controls" @keydown=${key} @keyup=${(e: KeyboardEvent) => e.key === ' ' && e.preventDefault()}>
        <button type="button" data-replay="back" aria-label="Step back" @click=${() => r.stepBack()}>‹</button>
        <button type="button" data-replay="play" aria-label=${r.playing ? 'Pause' : 'Play'} @click=${() => r.toggle()}>${r.playing ? '❚❚' : '▶'}</button>
        <button type="button" data-replay="forward" aria-label="Step forward" @click=${() => r.stepForward()}>›</button>
        <div class="speeds" role="radiogroup" aria-label="Playback speed">
          ${SPEEDS.map((s) => html`<button type="button" role="radio" data-speed=${s} aria-checked=${r.speed === s} @click=${() => r.setSpeed(s)}>${s}×</button>`)}
        </div>
        <div class="slider" role="slider" tabindex="0" aria-label="Replay position" aria-valuemin="0" aria-valuemax=${r.total} aria-valuenow=${r.step} aria-valuetext=${parts.filter((_, i) => i !== 1).join(', ')}
          ${ref((el) => (el as HTMLElement | undefined)?.style.setProperty('--_p', `${pct}%`))}
          @keydown=${(e: KeyboardEvent) => this.sliderKey(e)}
          @pointerdown=${(e: PointerEvent) => {
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            this.dragging = true;
            this.scrub(e);
          }}
          @pointermove=${(e: PointerEvent) => this.dragging && this.scrub(e)}
          @pointerup=${() => {
            this.dragging = false;
          }}></div>
        <div class="readout" data-replay-readout>${parts.map((p, i) => (i === 1 ? html`<time datetime=${p} title=${p}>${this.humanTime(p)}</time>` : html`<span>${p}</span>`))}</div>
      </div>
      <div class="sr-only" role="status" aria-live="polite" data-replay-live>${this.liveText}</div>
    </div>`;
  }

  override render() {
    const model = resolveBoard({ source: '', board: this.board });
    const derived = derive(model, new Date(this.now ?? Date.now()));
    this.layout = layoutGraph(model, derived);
    this.titles = new Map(model.tasks.map((t) => [t.id, t.title]));
    this.agents = new Map(model.tasks.map((t) => [t.id, t.agent]));
    const replaying = this.replay.active;
    const { edges, width, height } = this.layout;
    const nodes: ViewNode[] = replaying
      ? replayLayout(model, this.replay.history, this.replay.step, this.layout).nodes
      : this.layout.nodes;
    this.replayNodes = nodes;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const stop = nodes.some((n) => n.id === this.tabStop) ? this.tabStop : nodes[0]?.id;
    const marker = (cls: string) =>
      svg`<marker id=${`arrow-${cls}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path class="arrow ${cls}" d="M0,0 L10,5 L0,10 z"></path></marker>`;
    return html`${this.renderReplayBar()}${svg`<svg class=${replaying ? 'replaying' : ''} width=${width} height=${height} viewBox="0 0 ${width} ${height}" role="group" aria-label="Dependency graph" @focusin=${(
      e: Event,
    ) => {
      const id = (e.target as Element).getAttribute?.('data-task-id');
      if (id) this.tabStop = id;
    }}>
      <defs>${marker('plain')}${marker('cycle')}${marker('critical')}</defs>
      ${edges.map((edge) => {
        const crit =
          !edge.cycle &&
          byId.get(edge.from)?.critical === true &&
          byId.get(edge.to)?.critical === true;
        const cls = edge.cycle ? 'cycle' : crit ? 'critical' : 'plain';
        return svg`<path class="edge ${edge.cycle ? 'cycle' : ''} ${crit ? 'critical' : ''}"
          data-from=${edge.from} data-to=${edge.to} d=${this.edgePath(edge, byId)}
          marker-end=${`url(#arrow-${cls})`}></path>`;
      })}
      ${nodes.map((n) => this.renderNode(n, stop))}
    </svg>`}`;
  }
}

if (!customElements.get('boardy-graph')) {
  customElements.define('boardy-graph', BoardyGraph);
}

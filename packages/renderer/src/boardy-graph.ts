import { type Board, derive } from '@boardy/core';
import { css, LitElement, svg } from 'lit';
import {
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  type GraphEdge,
  type GraphLayout,
  type GraphNode,
  layoutGraph,
} from './graph-layout.js';
import { resolveBoard } from './view-model.js';

const TITLE_MAX = 20;

/** Dependency graph view: layered SVG, critical path highlight, keyboard roving focus. */
export class BoardyGraph extends LitElement {
  static override properties = {
    board: { attribute: false },
    now: { attribute: false },
    tabStop: { state: true },
  };

  static override styles = css`
    :host {
      display: block;
      overflow: auto;
      padding: var(--_space);
    }
    svg {
      display: block;
      font-family: var(--_font-family);
      font-size: var(--_font-size);
    }
    .edge {
      fill: none;
      stroke: var(--_muted);
      stroke-width: 1.5;
    }
    .edge.cycle {
      stroke: var(--_warn);
      stroke-dasharray: 5 4;
    }
    .edge.critical {
      stroke: var(--_accent);
      stroke-width: 2.5;
    }
    .arrow {
      fill: var(--_muted);
    }
    .arrow.cycle {
      fill: var(--_warn);
    }
    .arrow.critical {
      fill: var(--_accent);
    }
    .node {
      cursor: pointer;
      outline: none;
    }
    .node rect {
      fill: var(--_card-bg);
      stroke: var(--_border);
      stroke-width: 1.5;
    }
    .node text {
      fill: var(--_fg);
    }
    .node .id {
      font-weight: 600;
    }
    .node.state-done rect {
      stroke: var(--_muted);
      opacity: 0.7;
    }
    .node.state-ready rect,
    .node.state-claimed rect {
      stroke: var(--_accent);
    }
    .node.state-blocked rect,
    .node.state-stale rect {
      stroke: var(--_warn);
    }
    .node.critical rect {
      stroke: var(--_accent);
      stroke-width: 3;
    }
    .node:focus-visible rect {
      stroke: var(--_accent);
      stroke-width: 3;
      stroke-dasharray: 2 2;
    }
  `;

  declare board: Board | undefined;
  declare now: Date | string | undefined;
  declare tabStop: string | undefined;

  private layout: GraphLayout = { nodes: [], edges: [], width: 0, height: 0 };
  private titles = new Map<string, string>();

  private move(e: KeyboardEvent, node: GraphNode): void {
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

  private edgePath(edge: GraphEdge, byId: Map<string, GraphNode>): string {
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

  private renderNode(node: GraphNode, stop: string | undefined) {
    const title = this.titles.get(node.id) ?? '';
    const shown = title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title;
    const label = `${node.id} ${title}, ${node.state}${node.critical ? ', on critical path' : ''}`;
    return svg`<g class="node state-${node.state}${node.critical ? ' critical' : ''}" role="button"
      tabindex=${node.id === stop ? 0 : -1} aria-label=${label}
      data-task-id=${node.id} data-layer=${node.layer} data-critical=${node.critical}
      transform="translate(${node.x},${node.y})"
      @keydown=${(e: KeyboardEvent) => this.move(e, node)}>
      <rect width=${GRAPH_NODE_WIDTH} height=${GRAPH_NODE_HEIGHT} rx="6"></rect>
      <text class="id" x="8" y="14">${node.id}</text>
      <text class="title" x="8" y="29">${shown}</text>
    </g>`;
  }

  override render() {
    const model = resolveBoard({ source: '', board: this.board });
    const derived = derive(model, new Date(this.now ?? Date.now()));
    this.layout = layoutGraph(model, derived);
    this.titles = new Map(model.tasks.map((t) => [t.id, t.title]));
    const { nodes, edges, width, height } = this.layout;
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const stop = nodes.some((n) => n.id === this.tabStop) ? this.tabStop : nodes[0]?.id;
    const marker = (cls: string) =>
      svg`<marker id=${`arrow-${cls}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="arrow ${cls}" d="M0,0 L10,5 L0,10 z"></path></marker>`;
    return svg`<svg width=${width} height=${height} viewBox="0 0 ${width} ${height}" role="group" aria-label="Dependency graph" @focusin=${(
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
    </svg>`;
  }
}

if (!customElements.get('boardy-graph')) {
  customElements.define('boardy-graph', BoardyGraph);
}

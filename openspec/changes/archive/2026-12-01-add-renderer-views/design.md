# Design

## Context

The renderer is built from Lit components (`boardy-board`, `board-view`, `boardy-drawer`, `boardy-roster`, `boardy-diagnostics`) with pure model modules (`view-model`, `roster-model`). It runs under a strict CSP, so it uses CSSOM and never inline `style=`. Rendering uses keyed `repeat`, and the drawer and focus are restored by task id. The IIFE is 49.3 KB of a 90 KB gzipped budget. Tests are playwright-bdd over `features/board-renderer/`, using fixtures and a fake clock.

## Goals / Non-Goals

**Goals:** three views that reuse the existing drawer and theme tokens, with pure, unit-tested models, and no new runtime dependencies.

**Non-Goals:** persistence, editing, graph zoom.

## Decisions

- **Pure models first.** Each view has its own pure module:
  - `swimlanes.ts`: `toLanes(vm, by)`
  - `timeline-model.ts`: `toTimeline(board, now, filters)`
  - `graph-layout.ts`: `layoutGraph(board, derived)`, returning nodes `{id, layer, order, x, y, state, critical}` and edges `{from, to, cycle}`

  The components only render. This keeps the logic unit-testable without a browser.
- **No graph library.** dagre and elk would cost 30–100 KB. The layout is hand-written instead:
  1. Break cycles: a DFS in file order marks back-edges as `cycle`.
  2. Layer each node by its longest path from a source.
  3. Order within each layer with 4 barycentric sweeps.
  4. Place nodes on a fixed grid.

  This is roughly O(V+E) per sweep, and fine for hundreds of tasks.
- **Critical path.** Take the longest chain, by node count, over the not-done subgraph, computed by DP on the acyclic graph (cycle edges removed). Ties break by file order of the chain's first node. A chain shorter than two tasks is not a path, so a board without dependencies highlights nothing. Done and cancelled tasks are excluded, which is what makes "done tasks break the path" hold.
- **SVG under CSP.** Lit `svg` templates. Geometry goes in SVG attributes (`x`, `y`, `d`), which the CSP allows. Colour comes from classes bound to `--boardy-*` tokens. Nothing sets inline styles.
- **Accessibility.** Graph nodes are `<g role="button" tabindex>` with a roving tabindex in layer order, an `aria-label` of "T-003 Title, state, on critical path", and Enter to open. The tab control uses `role="tablist"`. The axe audit covers each view.
- **Timeline.** Malformed log lines are excluded, and core already flags them (BD103). Day separators use UTC. Relative time uses compact units: `s`, `m`, `h`, `d`. The view renders up to 500 entries, then offers a "Show more" button.
- **Swimlanes.** A per-view selector. The lane key comes from the task fields. Agent lanes use the agent chip.
- **Performance fixture.** A deterministic generator extends the existing 200-task fixture with dependencies and log entries.

## Risks / Trade-offs

- [The bundle size grows] → The size-check gate stays in force. The expected cost is under 8 KB.
- [Graph layout is unreadable on very wide boards] → The graph scrolls natively, and layout quality is good enough for an agent-scale board of a few hundred tasks.
- [The critical path is ambiguous without estimates] → The rule is documented, and ties break deterministically.

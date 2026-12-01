# Proposal

## Why

The MVP renderer shows *what state* each task is in. It doesn't show *what's happening*, *what's blocking progress*, or *who is working on which part of the board*. Those were the three views deferred from the MVP. They are what a person watching a swarm of agents actually needs from `boardy view`, VS Code, and JetBrains.

## What Changes

- **View switcher.** The board offers the views Board, Timeline, and Graph. Hosts can set the view through a `view` property or attribute. The renderer emits a `boardy-view-change` event, so hosts can persist the choice if they want; the renderer stays storage-free.
- **Swimlanes.** The Board view can group rows by `group` or by `agent`, with a "(none)" lane.
- **Activity timeline.** All task Log entries merged newest-first, with day separators, relative times computed from `now`, filters by agent and group, and an entry that opens its task's drawer.
- **Dependency graph.** A layered SVG DAG coloured by derived state. It highlights the critical path, meaning the longest chain of not-done tasks. A dependency cycle is still drawn, with its back-edges marked, and never crashes the view. Nodes are keyboard-navigable and open the drawer.
- All new views keep the existing guarantees: read-only, zero network, strict CSP (no inline `style=`), axe-clean, the theme tokens, and the 90 KB gzipped budget. The bundle is currently 49.3 KB.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `board-renderer`: adds requirements for the view switcher, swimlanes, timeline, dependency graph, and new-view performance.

## Impact

- `packages/renderer`: new view components and pure model modules (`swimlanes`, `timeline-model`, `graph-layout`).
- The IIFE bundle grows, and is still gated by size-check.
- Hosts need no changes. Persisting the view is optional and left for later.

## Out of scope

- Persisting the selected view in any host.
- Editing from any view.
- Graph zoom and pan beyond native scrolling.
- Critical path weighted by estimates; the format has no estimate field.

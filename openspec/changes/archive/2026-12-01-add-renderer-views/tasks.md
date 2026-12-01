# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Shell

- [x] 1.1 [model:sonnet] [after:-] View switcher (`view` property/attribute, tablist, `boardy-view-change`, unknown→board) with timeline and graph placeholders. Gherkin first: "Switch to timeline", "Host selects view", "Unknown view falls back"; verify: scenarios pass and the existing renderer bdd stays green

## 2. Swimlanes

- [x] 2.1 [model:sonnet] [after:1.1] `swimlanes.ts` pure model plus the lane selector UI in the board view. Unit tests first for ordering and "(none)". Gherkin: "Lanes by agent", "Lanes by group keep columns"; verify: scenarios and unit tests pass, and keyboard nav still passes

## 3. Timeline

- [x] 3.1 [model:sonnet] [after:1.1] `timeline-model.ts` (merge, sort, UTC day groups, relative time, filters, 500 cap) and the timeline component (entry opens drawer). Unit tests first. Gherkin: "Merged newest first", "Relative time", "Filter by agent", "Entry opens drawer"; verify: scenarios and unit tests pass

## 4. Graph

- [x] 4.1 [model:opus] [after:-] `graph-layout.ts`: cycle breaking, longest-path layering, barycentric ordering, grid placement, critical path DP. Unit tests and a fast-check property (every non-cycle edge goes from a lower layer to a higher one; the critical path is a valid chain of not-done tasks); verify: tests pass and layout of 500 nodes takes under 20ms
- [x] 4.2 [model:sonnet] [after:1.1,4.1] Graph component (Lit svg, state classes, critical highlight, cycle edge style, roving focus, Enter opens drawer). Gherkin first: "Layers follow dependencies", "Critical path highlighted", "Done tasks break the critical path", "No chain means no critical path", "Cycle drawn safely", "Node opens drawer"; verify: scenarios pass

## 5. Guarantees and docs

- [x] 5.1 [model:sonnet] [after:2.1,3.1,4.2] Extend the guardrails to the new views: the axe audit per view, the zero-network and CSP scenarios with each view open, the size-check budget, and the performance fixture. Gherkin first: "Large board views render fast"; verify: renderer bdd and size-check pass, and the axe audit is clean on all views
- [x] 5.2 [model:haiku] [after:5.1] Document views, swimlanes, the `view` attribute and the `boardy-view-change` event in packages/renderer/README.md and docs/cli.md (`boardy view`); verify: the README snippet runs in the harness

## Workflow follow-up

- Run `pnpm trace --strict --literals --results --change add-renderer-views`, then archive.

# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. History

- [x] 1.1 [model:sonnet] [after:-] `packages/core/src/history.ts` (vocabulary, events, ordering, unknown set), exported. Gherkin first: "Narration ignored", "Moved to column", "History from transition log", "Events ordered across tasks", "Task without history"; plus unit tests; verify: scenarios pass and core coverage stays at 90/85
- [x] 1.2 [model:sonnet] [after:1.1] `tools/backfill-history` (x-openspec → tasks.md line incl. archive → first ticked revision via git and checkpoint refs → `done` Log entry by `<x-model>-1` at the commit's UTC time, dependency-ordered within a timestamp, idempotent, `--dry-run`). Unit tests against a temp git repo first; verify: tests pass and the dry run on this repo reports a done timestamp for every task that lacks one

- [x] 1.3 [model:sonnet] [after:1.1] Tie-break equal timestamps dependency-first in `history()`. Gherkin first: "Equal timestamps follow dependencies"; verify: the scenario passes, the existing history scenarios stay green, and core coverage stays at 90/85

## 2. Replay

- [x] 2.1 [model:opus] [after:1.1] `replay-model.ts` (`stateAt`, not-started and before-history flags, layoutGraph override with positions fixed from the live layout) and `ReplayController` (injectable clock, speeds, auto-pause, clamp on update). Unit tests plus a property test (stepping forward then back returns identical states); verify: tests pass
- [x] 2.2 [model:sonnet] [after:2.1] Replay UI in the graph view (toolbar, slider, live-region readout, keyboard, styling, reduced motion). Gherkin first: all nine board-renderer replay scenarios; verify: scenarios pass, and existing graph, axe, CSP and network scenarios stay green with replay active

## 3. Data, guardrails and docs

- [x] 3.1 [model:haiku] [after:1.2,1.3] Run the backfill on boardy.board.md (dry run first, then for real) and verify that `boardy validate` is clean and core `history()` reports no unknown tasks except ones that are genuinely undone; verify: validate exits 0 and the counts are reported
- [x] 3.2 [model:haiku] [after:2.2,3.1] Document the transition vocabulary (docs/format.md) and replay (renderer README, `boardy view` docs); verify: doc-check passes and the README snippet runs

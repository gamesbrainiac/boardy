# Design

## Context

The CLI already writes these transition messages through its transactions. On this repo's board, 69 of 108 tasks have no transition history, because they were synced in already done. The graph view uses a pure `layoutGraph(board, derived)`, which recomputes the critical path from derived states. The renderer has a reactive clock controller and runs under a strict CSP.

## Decisions

- **History lives in core.** `history(board): { events, unknown: Set<id> }` is pure and browser-safe. Its vocabulary is fixed in the spec, so tools agree on it, and the CLI emitting it is now a contract. Events are sorted by timestamp. Ties go dependency-first (topological over `depends`, ignoring cycles), then Log line order, then file order. This keeps backfilled same-commit completions in prerequisite order without inventing timestamps.
- **Replay state model.** `replay-model.ts` provides `stateAt(board, history, step)`, which returns a derived-like map:
  - `not-started` (new) before a task's first event;
  - `added` → backlog;
  - `claimed` → active, with agent;
  - `review` → review;
  - `done` → done;
  - `move` → the derived state of that column's kind;
  - `released` → ready.

  Unknown-history tasks are `done` throughout, with the `before-history` flag. The result feeds `layoutGraph` with an override for derived states, so the critical path is recomputed for free. Layout positions are computed ONCE from the live board, so nodes don't jump between steps; only state classes change.
- **Pacing.** Even steps: 600/300/150 ms. A `ReplayController` drives playback with the injectable clock, which keeps it deterministic under Playwright's fake clock. Playback pauses at the end.
- **Controls.**
  - A toolbar above the graph: Replay/Exit, step back, play/pause, step forward, speed radiogroup, and scrubber.
  - The scrubber is a `role="slider"` with `aria-valuenow`/`aria-valuetext`, built as a custom element rather than an `<input>`, which keeps the "no edit affordances" check meaningful.
  - The readout is a polite live region, throttled so playback doesn't flood screen readers: it announces only when paused or every 5th step.
- **Styling.**
  - `not-started` nodes use a dashed outline at 40% opacity.
  - `before-history` nodes are done-faded, with a small tag.
  - Transitions animate fill and rail for 200 ms, disabled under reduced motion.
  - Agent rings follow replayed claims.
  - No inline styles.
- **Live updates during replay.** History is recomputed and the step is clamped. Replay mode does not exit.
- **Backfill tool.**
  - `tools/backfill-history` maps each board task's `x-openspec: <change>#N.M` to its tasks.md line, including archived paths, using `git log --reverse -G`, with fallback to the commits and `refs/checkpoints/*`.
  - It finds the first revision where that checkbox is `[x]` and appends `- <commit time, UTC> <model>-1: done` through core `appendLog` inside `withBoardTransaction`.
  - Tasks that already have a `done` event are skipped, so it's idempotent, and it has a `--dry-run` mode.
  - Within a shared timestamp, Log order follows dependency order, so the replay steps through prerequisites first.

## Risks / Trade-offs

- [Coarse backfill timestamps] → They're stated in the proposal. Even pacing still steps one task at a time.
- [Hand-written logs that mimic the vocabulary] → They count as transitions by definition, which is documented in format.md.
- [Bundle growth] → The size-check gate applies. The expected cost is under 5 KB.

## Addendum (implementation)

- Not-started tasks DO count toward the replayed critical path. They are remaining work. Excluding them would contradict the "Critical path follows replay" scenario, where T-003 has not started when T-001 is done.

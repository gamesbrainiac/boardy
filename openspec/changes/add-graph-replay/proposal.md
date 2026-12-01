# Proposal

## Why

The graph shows where a board stands *now*. People watching agents work also want to see *how it got there*: which tasks were claimed when, what unblocked what, and how the critical path shrank. Boards already record that history in each task's Log, because the CLI writes a fixed vocabulary of transition messages.

## What Changes

- **Normative transition vocabulary.** The format defines the following Log messages as state transitions; any other message is narration.
  - `added by <agent>`
  - `claimed`
  - `claimed (reclaimed from <agent>)`
  - `sent to review`
  - `done`
  - `moved to <column-id>`
  - `released`
- **History reconstruction.** A new `@boardy/core` function `history(board)` turns those messages into an ordered list of events. Tasks with no transitions have *unknown history*.
- **Graph replay.** The graph tab gets a Replay mode:
  - Controls: play/pause, step back and forward, 1×/2×/4× speed, and a scrubber over events.
  - A readout shows each event's real timestamp and what happened.
  - Even pacing: 600 ms per step at 1×.
  - Keyboard: Space plays and pauses; ←/→ step.
  - Replayed node states and the critical path update at every step.
  - Tasks with unknown history are shown as done from the start and labelled "finished before history began".
  - Reduced motion is respected.
- **Backfill (repo tooling, not product).** A one-off `tools/backfill-history`:
  - Gives every board task without a completion event a `done` Log entry, dated by the git commit (or snapshot ref) in which its tasks.md checkbox was first ticked.
  - Attributes the entry to the task's model-tier agent.
  - Is idempotent, with a dry run.
  - Runs once on this repo's boardy.board.md.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `board-format`: adds the transition-vocabulary and history-reconstruction requirements.
- `board-renderer`: adds graph-replay requirements.

## Impact

- `packages/core`: `history.ts`.
- `packages/renderer`: `replay-model.ts` and the graph replay UI.
- `tools/backfill-history`.
- One data commit to boardy.board.md.
- The bundle grows, and is still gated by size-check.

## Out of scope

- Replay in the board and timeline tabs.
- Exporting replays as video.
- A CLI `--at` option for back-dating logs. Back-dating stays a repo-only tool.
- Minute-accurate timing for pre-board tasks. Backfilled timestamps are commit times, so tasks in the same commit share a timestamp.

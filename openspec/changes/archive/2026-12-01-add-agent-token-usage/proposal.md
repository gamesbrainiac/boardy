# Proposal

## Why

Orchestrators run many subagents on different model tiers. Nothing records how many tokens each agent spent, so the cost of the board's work is invisible. Only the orchestrator receives the usage figures, so the board needs a place to record them per agent, and the roster needs to show them.

## What Changes

- Agent registry entries take an optional `tokens` field, a non-negative integer count of tokens spent.
- A new error, `BD044 invalid-token-count`, for malformed counts.
- New command `boardy agent usage <id> <tokens> [--set]`. It adds to the agent's count by default; `--set` replaces it.
- The renderer roster shows each agent's token count compactly (e.g. "1.8M tokens"), with the exact figure for assistive technology.
- Orchestration practice, documented: record each subagent run's reported usage when its task is accepted.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `board-format`: adds the agent token count requirement.
- `board-validation`: adds token count validation.
- `cli`: adds the agent usage command.
- `board-renderer`: adds roster token usage.

## Impact

- core registry parsing, `setAgent`, diagnostics, and JSON model and schema
- `boardy agent` command
- the roster component
- docs

## Out of scope

- Dollar cost estimates.
- Per-task token counts.
- A graph or header total.
- Backfilling past usage: counts start from zero.
- The orchestrator's own usage, which isn't reported to it.

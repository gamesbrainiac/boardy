# Design

## Decisions

- **Where the count lives.** It goes on the agent registry entry, as a flow-value key in the existing `agents` map. `setAgent` writes the canonical key order (model, role, name, tokens). An update that omits `tokens` keeps the stored value, so `boardy agent add` on an existing agent never zeroes its usage. The minimal-diff guarantee is unchanged: only the agent's own line changes.
- **Usage command.** `agent usage` reads the current count inside the transaction, so concurrent increments from parallel orchestrators can't lose updates. The lock serialises them. It appends no task Log entry, because no task is affected.
- **Validation.** BD044 is an error, documented in docs/diagnostics.md, and doc-check enforces this. YAML integers above 2^53 are rejected too, so the count stays exact in JSON.
- **JSON model.** `agents[].tokens` is optional, and the schema is updated to match.
- **Roster.** Formatting is a pure helper with unit tests covering the boundaries: 999, 1000, 999949, 999950, and 1e6. The figure sits on its own line in muted tabular numerals, with no bars or charts. Placing it in the roster only was the user's choice.
- **Orchestration practice.** It is documented in docs/agents.md:
  - On accepting a subagent's task, add that run's reported tokens to its board agent.
  - For a resumed agent, add only the increase since the last report, because the reported figure is cumulative per agent.
  - The orchestrator's own usage stays unrecorded.

## Risks / Trade-offs

- [The count is self-reported by the orchestrator] → It's documented as such. Validation only guarantees the value is well-formed.

# Proposal

## Why

Agents that coordinate through markdown task lists have no shared, machine-checkable convention for task state, ownership, dependencies, or progress. As a result, orchestrators re-parse ad-hoc formats, and humans can't see at a glance who is doing what. Boardy defines that convention as a plain-markdown file format (`*.board.md`). Agents can edit it safely with minimal diffs, and tools can parse it losslessly.

## What Changes

- Define the `.board.md` format: YAML frontmatter (board config, columns with semantic kinds, agent registry, lease default); task-per-heading syntax; a field block; Acceptance checklist; append-only Log.
- Define derived task states (`ready`, `blocked`, `claimed`, `stale`, `done`) that tooling computes the same way everywhere.
- Define lossless round-trip and minimal-diff mutation guarantees.
- Define validation with stable diagnostic codes, severities, and source positions.
- Publish a canonical JSON model and its JSON Schema for consumers (renderer, JetBrains plugin, third parties).
- Implement all of this in `packages/core` (`@boardy/core`): parse, serialize, mutate, derive, validate.

## Capabilities

### New Capabilities

- `board-format`: The syntax and semantics of a `.board.md` document, its derived states, and its round-trip guarantees.
- `board-validation`: Detection and reporting of format errors and warnings with stable codes and positions.

### Modified Capabilities

None.

## Impact

- New package `packages/core` with zero runtime dependencies beyond a YAML parser. It must run in Node and in browsers/webviews.
- `docs/format.md` is the human-readable format reference. `schema/board.schema.json` is the JSON model schema.
- The CLI, renderer, and IDE plugins all depend on this package.

## Out of scope

- Nested subtasks, swimlanes, timelines, and dependency-graph rendering.
- Multiple boards per file and cross-file dependencies.
- File locking and leases enforcement (owned by `cli`; the format only records lease data).

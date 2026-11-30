---
boardy: 1
title: add-board-format build
lease: 45m
id_prefix: T
agents:
  opus-architect: { model: opus, role: architect }
  sonnet-core-1: { model: sonnet, role: core, name: Core Implementer }
  sonnet-cli-1: { model: sonnet, role: cli }
  haiku-docs-1: { model: haiku, role: docs }
---

# add-board-format

Build board for the `add-board-format` OpenSpec change. Tasks are grouped by package so that
agents on different models can work in parallel.

## Parsing

### T-001 Line-based CST and frontmatter
status: done
agent: opus-architect
created: 2026-11-28T08:00:00Z
updated: 2026-11-28T12:40:00Z
priority: urgent
group: core
tags: parser, cst

Acceptance:
- [x] Round-trip preserves bytes
- [x] Version check reports BD002

Log:
- 2026-11-28T08:00:00Z opus-architect: claimed
- 2026-11-28T12:40:00Z opus-architect: round-trip property passing

### T-002 Columns and agent registry
status: done
agent: sonnet-core-1
created: 2026-11-28T09:00:00Z
updated: 2026-11-29T11:00:00Z
priority: high
group: core
depends: T-001

Acceptance:
- [x] Default columns match the spec
- [x] Duplicate column ids report BD012

Log:
- 2026-11-29T11:00:00Z sonnet-core-1: columns merged

### T-003 Task headings and field block
status: done
agent: sonnet-core-1
created: 2026-11-28T09:30:00Z
updated: 2026-11-29T15:00:00Z
priority: high
group: core
depends: T-001

Acceptance:
- [x] Level-3 heading without an id warns BD102
- [x] Full field block parses

Log:
- 2026-11-29T15:00:00Z sonnet-core-1: fields merged

## Semantics

### T-004 Derived states
status: doing
agent: sonnet-core-1
lease: 2026-11-30T21:15:00Z
created: 2026-11-29T16:00:00Z
updated: 2026-11-30T20:30:00Z
priority: high
group: core
depends: T-002, T-003
tags: derive

Implement the precedence table from docs/format.md. `now` is always injected.

Acceptance:
- [x] Ready and blocked cases
- [ ] Stale claim at lease expiry
- [ ] Cancelled dependency blocks

Log:
- 2026-11-30T20:30:00Z sonnet-core-1: stale case in progress

### T-005 Diagnostics registry
status: doing
agent: sonnet-cli-1
lease: 2026-11-30T21:00:00Z
created: 2026-11-29T16:30:00Z
updated: 2026-11-30T19:50:00Z
priority: medium
group: cli
depends: T-001

Acceptance:
- [x] Every code has a name and severity
- [ ] Position mapping for frontmatter keys

Log:
- 2026-11-30T19:50:00Z sonnet-cli-1: registry written

### T-006 Mutations with minimal diffs
status: ready
depends: T-004
created: 2026-11-30T09:00:00Z
priority: high
group: core
tags: mutate

Acceptance:
- [ ] Status change touches one line
- [ ] Add task uses the next id and appends at EOF

### T-007 Board CLI list command
status: ready
depends: T-004, T-005
priority: medium
group: cli
tags: cli

Acceptance:
- [ ] Lists tasks with derived state
- [ ] Exits non-zero on validation errors

## Documentation

### T-008 Format reference
status: review
agent: haiku-docs-1
lease: 2026-11-30T22:00:00Z
created: 2026-11-30T10:00:00Z
updated: 2026-11-30T20:10:00Z
priority: low
group: docs
depends: T-002, T-003

Acceptance:
- [x] Sections cover every normative requirement
- [x] Cheat-sheet included

Log:
- 2026-11-30T20:10:00Z haiku-docs-1: ready for review

### T-009 Example boards
status: backlog
priority: low
group: docs
depends: T-008
tags: docs, examples

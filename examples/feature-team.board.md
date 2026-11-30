---
boardy: 1
title: Feature Team
lease: 1h
id_prefix: FT
columns:
  - { id: todo, kind: backlog, name: To Do }
  - { id: ready, kind: ready, name: Ready }
  - { id: in-progress, kind: active, name: In Progress, wip: 2 }
  - { id: qa, kind: review, name: QA }
  - { id: shipped, kind: done, name: Shipped }
  - { id: dropped, kind: cancelled, name: Dropped }
agents:
  backend-1: { model: sonnet, role: backend, name: Backend One }
  frontend-1: { model: sonnet, role: frontend }
  qa-bot: { model: haiku, role: review }
---

# Feature Team: Saved Searches

## Sprint 14

### FT-001 Search filter API
status: shipped
agent: backend-1
created: 2026-11-24T09:00:00Z
updated: 2026-11-27T16:20:00Z
priority: high
group: search
tags: api, search

Filters accept tags and date ranges. Pagination stays stable across filters.

Acceptance:
- [x] Endpoint accepts tag and date filters
- [x] Pagination stays stable across filters

Log:
- 2026-11-24T09:15:00Z backend-1: claimed
- 2026-11-27T16:20:00Z backend-1: merged

### FT-002 Filter chips UI
status: in-progress
agent: frontend-1
lease: 2026-11-30T18:00:00Z
depends: FT-001
created: 2026-11-25T10:00:00Z
updated: 2026-11-30T10:30:00Z
priority: medium
group: search
tags: ui

Chips render from the API schema.

Acceptance:
- [x] Chips render from the API schema
- [ ] Keyboard navigation
- [ ] Empty state copy reviewed

Log:
- 2026-11-25T10:00:00Z frontend-1: claimed
- 2026-11-30T10:30:00Z frontend-1: keyboard focus ring in progress

### FT-003 Saved searches storage
status: in-progress
agent: backend-1
lease: 2026-11-30T19:00:00Z
depends: FT-001
created: 2026-11-28T09:00:00Z
updated: 2026-11-30T08:45:00Z
priority: high
group: search
tags: api, storage

Acceptance:
- [x] Migration adds the saved_searches table
- [ ] CRUD endpoints
- [ ] Per-user quota

Log:
- 2026-11-28T09:00:00Z backend-1: claimed
- 2026-11-30T08:45:00Z backend-1: migration merged

### FT-004 Share saved searches
status: ready
depends: FT-002, FT-003
priority: medium
group: search
tags: ux, sharing

Acceptance:
- [ ] Share dialog
- [ ] Permission check on shared views

### FT-005 Export results to CSV
status: todo
priority: low
group: export
tags: export

### FT-006 Retire search v1 endpoint
status: dropped
priority: low
group: search

Superseded by the v2 filter API in FT-001.

### FT-007 Search latency dashboard
status: qa
agent: qa-bot
lease: 2026-11-30T17:00:00Z
depends: FT-001
created: 2026-11-26T14:00:00Z
updated: 2026-11-30T09:10:00Z
priority: medium
group: search

Acceptance:
- [x] p95 latency panel added
- [ ] Alert threshold agreed

Log:
- 2026-11-30T09:10:00Z qa-bot: panel added, waiting on threshold

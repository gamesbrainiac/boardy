---
boardy: 1
title: Auth Service
lease: 2h
id_prefix: T
columns:
  - { id: todo, kind: backlog, name: To Do }
  - { id: ready, kind: ready }
  - { id: wip, kind: active, wip: 2 }
  - { id: review, kind: review }
  - { id: shipped, kind: done }
  - { id: dropped, kind: cancelled }
agents:
  backend-1: { model: sonnet, role: backend, name: Backend One }
  reviewer: { model: opus, role: review }
owner: platform-team
x-orchestrator: claude
---

# Auth Service

Free-form preamble text.

## Sprint 1

### T-001 Design token schema
status: shipped
agent: backend-1
created: 2026-11-29T09:00:00Z
updated: 2026-11-30T10:00:00Z
priority: high

Schema agreed with the security team.

Acceptance:
- [x] Schema documented
- [x] Reviewed

Log:
- 2026-11-30T09:30:00Z backend-1: claimed
- 2026-11-30T10:00:00Z backend-1: done

### T-002 Implement JWT refresh
status: wip
agent: backend-1
lease: 2026-11-30T21:34:00Z
depends: T-001, T-003
group: auth
priority: urgent
tags: api, security
created: 2026-11-30T09:00:00Z
updated: 2026-11-30T21:04:00Z
estimate: 3h
x-ticket: AUTH-42

Refresh tokens rotate on every use.

Acceptance:
- [x] Rotation implemented
- [ ] Replay detection
- [ ] Docs updated

Log:
- 2026-11-30T21:04:00Z backend-1: claimed
- 2026-11-30T21:10:00Z backend-1: rotation done

## Sprint 2

### T-003 Rate limiting
status: ready
depends: T-001
group: auth
priority: medium
tags: api

### T-004 Audit logging
status: todo
priority: low

### T-005 Legacy cleanup
status: dropped

---
boardy: 1
columns:
  - id: todo
    kind: backlog
  - id: doing
    kind: active
  - id: done
    kind: done
---

### T-001 Claimed one
status: doing
agent: backend-1
lease: 2999-01-01T00:00:00Z

### T-002 Claimed two
status: doing
agent: backend-2
lease: 2999-01-01T00:00:00Z

### T-003 Claimed three
status: doing
agent: backend-3
lease: 2999-01-01T00:00:00Z

### T-004 Ready one
status: todo

### T-005 Ready two
status: todo

### T-006 Ready three
status: todo

### T-007 Ready four
status: todo

### T-008 Ready five
status: todo

### T-009 Expired lease
status: doing
agent: backend-4
lease: 2000-01-01T00:00:00Z

### T-010 Finished
status: done

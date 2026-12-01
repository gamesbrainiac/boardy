@board-format
Feature: Dependencies and derived task states
  Every tool computes the same derived state for a task at a given time. The first
  matching rule wins: done, stale, claimed, blocked, ready, idle.

  Scenario: Dependency satisfied
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: done

      ### T-002 Second
      status: backlog
      depends: T-001
      """
    When derived states are computed at "2026-11-30T21:30:00Z"
    Then task "T-002" is not derived as "blocked"

  Scenario: Dependency on cancelled task
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: cancelled

      ### T-002 Second
      status: backlog
      depends: T-001
      """
    When derived states are computed at "2026-11-30T21:30:00Z"
    Then task "T-002" is derived as "blocked"

  Scenario: Ready task
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: done

      ### T-002 Second
      status: ready
      depends: T-001
      """
    When derived states are computed at "2026-11-30T21:30:00Z"
    Then task "T-002" is derived as "ready"

  Scenario: Stale claim
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: doing
      agent: backend-1
      lease: 2026-11-30T21:00:00Z
      """
    When derived states are computed at "2026-11-30T21:30:00Z"
    Then task "T-001" is derived as "stale"

  Scenario: Blocked task
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: backlog, kind: backlog }
        - { id: doing, kind: active }
        - { id: done, kind: done }
      ---

      ### T-001 First
      status: doing

      ### T-002 Second
      status: backlog
      depends: T-001
      """
    When derived states are computed at "2026-11-30T21:30:00Z"
    Then task "T-002" is derived as "blocked"

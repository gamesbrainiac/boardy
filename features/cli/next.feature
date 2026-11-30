@cli
Feature: Next command
  `boardy next` selects the best ready task: highest priority first, ties broken by file order.
  `--reclaim` also considers stale tasks and `--claim` claims the selection atomically.

  Background:
    Given the current time is "2026-11-30T21:00:00Z"

  Scenario: Highest priority wins
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: ready
      priority: medium

      ### T-002 Second task
      status: ready
      priority: high
      """
    When I run "boardy next --json"
    Then the exit code is 0
    And the JSON field "data.task.id" equals "T-002"

  Scenario: File order breaks ties
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-005 Fifth task
      status: ready
      priority: high

      ### T-003 Third task
      status: ready
      priority: high
      """
    When I run "boardy next --json"
    Then the exit code is 0
    And the JSON field "data.task.id" equals "T-005"

  Scenario: Nothing ready
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:30:00Z

      ### T-002 Second task
      status: ready
      depends: T-003

      ### T-003 Third task
      status: doing
      agent: c
      lease: 2026-11-30T21:30:00Z
      """
    When I run "boardy next --json"
    Then the exit code is 0
    And the JSON field "data.task" equals "null"

  Scenario: Reclaim stale task
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-004 Fourth task
      status: doing
      agent: a
      lease: 2026-11-30T20:50:00Z
      """
    When I run "boardy next --reclaim --claim --agent b"
    Then the exit code is 0
    And task "T-004" in "plan.board.md" has agent "b"
    And the file "plan.board.md" contains "reclaimed from a"

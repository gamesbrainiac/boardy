@cli
Feature: List and show tasks
  `boardy list` filters tasks by derived state, agent and group; `boardy show` prints one task.

  Background:
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 Ready task
      status: ready
      group: auth

      ### T-002 Blocked task
      status: ready
      depends: T-001

      ### T-003 Claimed task
      status: doing
      agent: backend-1
      lease: 2026-11-30T22:00:00Z
      group: auth

      ### T-004 Other claimed task
      status: doing
      agent: backend-2
      lease: 2026-11-30T22:00:00Z
      group: ui
      Acceptance:
      - [x] one
      - [ ] two
      Log:
      - 2026-11-30T20:00:00Z backend-2: started
      """
    And the current time is "2026-11-30T21:00:00Z"

  Scenario: Filter by derived state
    When I run "boardy list --state ready"
    Then the exit code is 0
    And stdout contains "T-001"
    And stdout does not contain "T-002"
    And stdout does not contain "T-003"

  Scenario: Combined filters
    When I run "boardy list --agent backend-1 --group auth"
    Then the exit code is 0
    And stdout contains "T-003"
    And stdout does not contain "T-001"
    And stdout does not contain "T-004"

  Scenario: Unknown task id
    When I run "boardy show T-999"
    Then the exit code is 5
    And stderr contains "T-999"

  Scenario: JSON success output
    When I run "boardy show T-004 --json"
    Then the exit code is 0
    And the JSON field "ok" equals "true"
    And the JSON field "data.task.id" equals "T-004"
    And the JSON field "data.task.state" equals "claimed"
    And the JSON output validates against "schema/cli-output.schema.json"

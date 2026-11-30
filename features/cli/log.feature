@cli
Feature: Log command and mutation bookkeeping
  `boardy log` appends a single-line Log entry by the calling agent; every successful mutation
  logs to the affected task and sets its `updated` field.

  Background:
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: doing
      agent: backend-1
      updated: 2026-11-30T20:00:00Z
      Log:
      - 2026-11-30T20:00:00Z backend-1: claimed

      ### T-002 Second task
      status: ready
      """
    And the current time is "2026-11-30T21:04:00Z"

  Scenario: Append message
    When I run "boardy log T-001 'tests green' --agent a"
    Then the exit code is 0
    And the last log entry of task "T-001" in "plan.board.md" is "2026-11-30T21:04:00Z a: tests green"
    And task "T-001" in "plan.board.md" has updated "2026-11-30T21:04:00Z"

  Scenario: Move is logged
    When I run "boardy move T-001 review --agent backend-1"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "review"
    And task "T-001" in "plan.board.md" has updated "2026-11-30T21:04:00Z"
    And the last log entry of task "T-001" in "plan.board.md" is "2026-11-30T21:04:00Z backend-1: moved to review"

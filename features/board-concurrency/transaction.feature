@board-concurrency
Feature: Board transactions
  Every mutating command runs inside a board transaction: it takes the exclusive lock, reads the
  board fresh, runs the command, refuses to write new errors, writes atomically and releases.

  Background:
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: ready

      ### T-005 Badly prioritised task
      status: backlog
      priority: p9
      """
    And the current time is "2026-11-30T21:00:00Z"

  Scenario: Lock released after mutation
    When I run 'boardy claim T-001 --agent a'
    Then the exit code is 0
    And no <board>.lock file remains next to "plan.board.md"
    When I run 'boardy claim T-001 --agent b'
    Then the exit code is 3
    And no <board>.lock file remains next to "plan.board.md"

  Scenario: Lock timeout
    Given a lock on "plan.board.md" held by agent "other" acquired 0 seconds ago
    And the environment has BOARDY_LOCK_TIMEOUT=200
    When I run 'boardy log T-001 "x" --agent a'
    Then the exit code is 4
    And the command finished within 3000 ms
    And stderr contains "other"
    And the file "plan.board.md" is unchanged

  Scenario: Abandoned lock is broken
    Given a lock file on "plan.board.md" held by agent "old-agent" with acquiredAt 60 seconds ago
    When I run 'boardy log T-001 "x" --agent a'
    Then the exit code is 0
    And stderr contains "broke stale lock"
    And stderr contains "old-agent"
    And the file "plan.board.md" contains "2026-11-30T21:00:00Z a: x"
    And no lock file remains next to "plan.board.md"

  Scenario: Mutation introducing an error is refused
    When I run 'boardy add "X" --priority p1 --agent a'
    Then the exit code is 1
    And stderr contains "BD041"
    And stderr contains "p1"
    And stderr does not contain "p9"
    And the file "plan.board.md" is unchanged
    And no lock file remains next to "plan.board.md"

  Scenario: Pre-existing errors do not block unrelated mutations
    When I run 'boardy log T-001 "progress" --agent a'
    Then the exit code is 0
    And the file "plan.board.md" contains "- 2026-11-30T21:00:00Z a: progress"
    And task "T-005" in "plan.board.md" has priority "p9"
    When I run "boardy validate"
    Then stdout contains "BD041"

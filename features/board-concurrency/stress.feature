@board-concurrency
Feature: Concurrency stress
  Real OS processes hit the same board at the same moment, released together by a start barrier.
  The invariants hold under that load: reads happen under the lock, so claims never collide and
  no update is lost, and writes are atomic, so a reader only ever sees complete boards.

  Background:
    Given the current time is "2026-11-30T21:00:00Z"
    And the environment variable BOARDY_LOCK_TIMEOUT is "30000"

  Scenario: Concurrent claimers get distinct tasks
    Given a board file "plan.board.md" with 10 ready tasks
    When agents "a1, a2, a3, a4, a5, a6, a7, a8" concurrently run "boardy next --claim --json --agent <agent>"
    Then every concurrent run exits with code 0
    And the concurrent runs claimed 8 distinct tasks
    And "plan.board.md" has exactly the claims reported by the concurrent runs
    And "plan.board.md" has exactly 8 "claimed" log entries, one per claimed task by its claimant
    And no lock file remains next to "plan.board.md"
    And "plan.board.md" has no error diagnostics
    When I run "boardy validate"
    Then the exit code is 0

  Scenario: Concurrent claim of same task
    Given a board file "plan.board.md" with 10 ready tasks
    When agents "a, b, c, d, e, f, g, h" concurrently run "boardy claim T-001 --json --agent <agent>"
    Then exactly 1 concurrent run exits with code 0
    And the other concurrent runs exit with code 3
    And "plan.board.md" has exactly the claims reported by the concurrent runs
    And "plan.board.md" has exactly 1 "claimed" log entries, one per claimed task by its claimant
    And no lock file remains next to "plan.board.md"
    And "plan.board.md" has no error diagnostics

  Scenario: Readers never see torn writes
    Given a board file "plan.board.md" with 10 ready tasks of 4 KB each
    When one process runs 200 "boardy log" mutations on "plan.board.md" while another parses it at least 200 times
    Then every mutation exits with code 0
    And every read by the reader is BD001-free and error-free
    And every read by the reader is a complete version the writer produced, in write order
    And the reader saw at least 2 different versions
    And "plan.board.md" has 200 log entries by "writer"
    And no lock file remains next to "plan.board.md"
    And "plan.board.md" has no error diagnostics

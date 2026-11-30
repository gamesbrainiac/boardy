@board-concurrency
Feature: Lease-based claim ownership
  A claim is held while its lease is in the future; once expired, `claim` may take it over.

  Background:
    Given the current time is "2026-11-30T21:00:00Z"

  Scenario: Claim of held task rejected
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:10:00Z
      """
    When I run "boardy claim T-001 --agent b"
    Then the exit code is 3
    And stderr contains "a"
    And stderr contains "2026-11-30T21:10:00Z"
    And task "T-001" in "plan.board.md" has agent "a"

  Scenario: Takeover of stale claim
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T20:55:00Z
      """
    When I run "boardy claim T-001 --agent b"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has agent "b"
    And the file "plan.board.md" contains "reclaimed from a"

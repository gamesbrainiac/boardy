@board-format
Feature: Board tasks
  Each `### <ID> <title>` heading starts a task whose field block carries its status,
  claim and scheduling fields. Other headings carry no task semantics.

  Scenario: Task parsed from heading
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-003 Implement JWT refresh
      status: doing
      """
    When it is parsed
    Then the board has 1 task
    And task "T-003" is titled "Implement JWT refresh" with status "doing"

  Scenario: Level-3 heading without an ID
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ## Sprint 1

      ### Notes
      Remember the milk.
      """
    When it is parsed
    Then diagnostic BD102 heading-not-task is reported at line 8
    And the board has 0 tasks
    And the section "Sprint 1" contains line 8

  Scenario: Section headings ignored
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ## Sprint 1

      ### T-1 First
      status: ready

      ### T-2 Second
      status: backlog
      """
    When it is parsed
    Then there are no errors
    And the board has 2 tasks
    And task "T-1" has no group

  Scenario: Full field block
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-9 Everything
      status: doing
      agent: backend-1
      lease: 2026-11-30T21:34:00Z
      depends: T-001, T-002
      group: auth
      priority: high
      tags: api, security
      created: 2026-11-30T20:00:00Z
      updated: 2026-11-30T21:04:00Z
      reviewer: carol
      """
    When it is parsed
    Then task "T-9" has field "agent" "backend-1"
    And task "T-9" has field "lease" "2026-11-30T21:34:00Z"
    And task "T-9" has field "group" "auth"
    And task "T-9" has field "priority" "high"
    And task "T-9" has depends "T-001, T-002" as a list
    And task "T-9" has tags "api, security" as a list
    And task "T-9" has field "created" "2026-11-30T20:00:00Z"
    And task "T-9" has field "updated" "2026-11-30T21:04:00Z"
    And task "T-9" preserves unknown field "reviewer" "carol"

  Scenario: Missing status
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-1 No status
      agent: backend-1
      """
    When it is parsed
    Then diagnostic BD020 missing-status is reported at line 6

  Scenario: Unknown status
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 Wait on vendor
      status: blocked
      """
    When it is validated
    Then diagnostic BD021 unknown-status is reported at line 7
    And the BD021 message mentions "backlog, ready, doing, review, done, cancelled"

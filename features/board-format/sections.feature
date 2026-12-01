@board-format
Feature: Task acceptance and log sections
  After the field block a task body may hold an `Acceptance:` checklist and a `Log:` list.
  Each section ends at the first line that is not a list item or continuation.

  Scenario: Acceptance progress
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-1 Checklist
      status: doing

      Acceptance:
      - [x] first
      - [ ] second
      - [x] third
      """
    When it is parsed
    Then task "T-1" has acceptance progress 2 of 3

  Scenario: Log entries parsed
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-1 Logged
      status: doing

      Log:
      - 2026-11-30T21:04:00Z backend-1: claimed
      """
    When it is parsed
    Then task "T-1" has a log entry "2026-11-30T21:04:00Z" "backend-1" "claimed"

  Scenario: Malformed log entry
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-1 Logged
      status: doing

      Log:
      - yesterday: did stuff
      """
    When it is validated
    Then diagnostic BD103 malformed-log-entry is reported at line 10
    And the board serializes to its source

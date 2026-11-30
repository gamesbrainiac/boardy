@board-format
Feature: Minimal-diff mutations
  Agents edit boards constantly, so every mutation changes only the lines it semantically
  affects and leaves every other line byte-for-byte intact.

  Scenario: Status change touches one line
    Given a board with 20 tasks
    When task T-007's status is changed from ready to doing
    Then the line diff between before and after contains exactly 1 changed line
    And task "T-007" has status "doing"

  Scenario: Append log entry
    Given a board whose task "T-002" has no Log section
    When a log entry is appended to task "T-002" by agent "backend-1" at "2026-11-30T21:04:00Z" with message "Started work"
    Then task "T-002" ends with a "Log:" line followed by "- 2026-11-30T21:04:00Z backend-1: Started work"
    And no other task's lines changed

  Scenario: Add task
    Given a board whose highest numeric task id with prefix T is T-012
    When a task is added without an explicit id
    Then it receives id "T-013" and is appended at the end of the document

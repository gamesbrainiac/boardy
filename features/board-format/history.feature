@board-format
Feature: Task history reconstruction
  Transition Log messages are reconstructed into a board history; narration never changes state.

  Scenario: Narration ignored
    Given a task whose Log contains `heartbeat` and `red: tests fail` and no transition messages
    When its history is reconstructed
    Then it has no transition events

  Scenario: Moved to column
    Given a task Log line `- 2026-11-30T21:10:00Z a: moved to qa`
    When its history is reconstructed
    Then it has one event of kind `move` with column `qa` at 2026-11-30T21:10:00Z by agent `a`

  Scenario: History from transition log
    Given T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`
    When the board history is reconstructed
    Then the events are claimed at 2026-11-30T21:00:00Z by `a`, then done at 2026-11-30T22:00:00Z by `a`

  Scenario: Events ordered across tasks
    Given T-002 claimed at 2026-11-30T20:00:00Z and T-001 claimed at 2026-11-30T21:00:00Z
    When the board history is reconstructed
    Then the T-002 event comes before the T-001 event

  Scenario: Equal timestamps follow dependencies
    Given T-002 listed before T-001 in the file, T-002 depending on T-001, and both with `done` at 2026-11-30T23:00:00Z
    When the board history is reconstructed
    Then the T-001 event comes before the T-002 event

  Scenario: Task without history
    Given T-003 in a done-kind column with no Log section
    When the board history is reconstructed
    Then T-003 is reported as having unknown history

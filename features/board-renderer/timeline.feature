@board-renderer
Feature: Activity timeline
  The timeline view lists every task log entry from the whole board, newest first.

  Scenario: Merged newest first
    Given T-001 logged at 2026-11-30T21:04:00Z and T-002 logged at 2026-11-30T22:10:00Z
    When the timeline view renders
    Then the T-002 entry appears before the T-001 entry

  Scenario: Relative time
    Given an entry logged at 2026-11-30T21:04:00Z and now set to 2026-11-30T21:34:00Z
    When the timeline view renders
    Then the entry shows "30m ago"

  Scenario: Filter by agent
    Given log entries by agents a and b
    When the agent filter is set to b
    Then only entries by b are listed

  Scenario: Entry opens drawer
    Given a timeline entry for T-002
    When the user activates it
    Then the detail drawer for T-002 opens

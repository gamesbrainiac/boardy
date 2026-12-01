@board-renderer
Feature: Agent roster
  A roster sidebar lists registry agents and agents referenced by tasks with their status.

  Scenario: Roster includes unregistered agents
    Given a registry with backend-1 and a task claimed by frontend-2
    When the board renders
    Then the roster lists both backend-1 and frontend-2

  Scenario: Roster status reflects leases
    Given backend-1 holds T-003 with an expired lease and no other claims, and backend-2 holds nothing
    When the board renders
    Then backend-1 shows status "stale" with current task T-003 and backend-2 shows "idle"

  Scenario: Compact token figure
    Given agents haiku-1 with tokens 950, sonnet-1 with tokens 12340, and opus-1 with tokens 1834221
    When the roster renders
    Then they show "950 tokens", "12.3k tokens", and "1.8M tokens"

  Scenario: Exact count for assistive technology
    Given agent opus-1 with tokens 1834221
    When the roster renders
    Then the opus-1 entry's accessible name includes "1,834,221 tokens"

  Scenario: No usage recorded
    Given agent orchestrator with no tokens field
    When the roster renders
    Then the orchestrator entry shows no token figure

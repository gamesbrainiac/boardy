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

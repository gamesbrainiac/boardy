@board-renderer
Feature: Swimlanes
  The board view groups cards into lanes by group or agent, each lane showing every column.

  Scenario: Lanes by agent
    Given tasks T-001 and T-003 with agent `a`, T-002 with agent `b`, and T-004 with no agent
    When lanes are set to `agent`
    Then the lanes appear in the order `a`, `b`, "(none)", and lane `a` contains T-001 and T-003

  Scenario: Lanes by group keep columns
    Given a board with columns todo, doing, and done, and tasks in groups `api` and `ui`
    When lanes are set to `group`
    Then both lanes show the columns todo, doing, and done in that order

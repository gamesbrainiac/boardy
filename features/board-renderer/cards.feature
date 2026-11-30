@board-renderer
Feature: Columns and task cards
  The board renders columns with WIP indicators and task cards with badges and an agent chip.

  Scenario: WIP exceeded indicator
    Given a board where column "doing" has wip 2 and holds 3 tasks
    When the board renders
    Then the header of column "doing" shows "3/2"
    And the header of column "doing" has the WIP-exceeded warning style

  Scenario: Unknown status column
    Given a board with a task T-001 with status "limbo" and no "limbo" column
    When the board renders
    Then the last column is "Unknown status" and holds T-001

  Scenario: Claimed card shows agent chip
    Given task T-003 with agent "backend-1", registry model "sonnet" and a future lease
    When the board renders
    Then the card T-003 shows "claimed"
    And the agent chip on T-003 shows "B1" with model "sonnet"

  Scenario: Blocked card lists blockers
    Given task T-005 depending on T-003 (active) and T-001 (done)
    When the board renders
    Then the card T-005 shows "blocked"
    And the card T-005 lists "T-003" as blocking but not "T-001"

  Scenario: Agent color is deterministic
    Given task T-003 with agent "backend-1", registry model "sonnet" and a future lease
    When the board renders twice
    Then both renders give the agent chip of T-003 the same color

  Scenario: No edit affordances
    Given the board fixture "full"
    When the board renders
    And the user clicks, double-clicks and drags every card
    Then no task data changed and no mutation event was emitted

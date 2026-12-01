@cli
Feature: Add and check commands
  `boardy add` appends a task with a generated id; `boardy check` toggles one acceptance item.

  Background:
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-003 Existing task
      status: ready

      ### T-012 Latest task
      status: ready

      ### T-001 Checklist task
      status: doing

      Acceptance:
      - [ ] first
      - [ ] second
      - [ ] third
      """
    And the current time is "2026-11-30T21:04:00Z"

  Scenario: Add task with dependency
    When I run 'boardy add "Write docs" --depends T-003 --agent a'
    Then the exit code is 0
    And stdout contains "T-013"
    And task "T-013" in "plan.board.md" has depends "T-003"
    And task "T-013" in "plan.board.md" has status "backlog"

  Scenario: Add with unknown dependency rejected
    When I run 'boardy add "X" --depends T-404 --agent a'
    Then the exit code is 1
    And stderr contains "BD031"
    And the file "plan.board.md" is unchanged

  Scenario: Tick acceptance item
    When I run "boardy check T-001 2 --agent a"
    Then the exit code is 0
    And the file "plan.board.md" contains "- [x] second"
    And the file "plan.board.md" does not contain "- [x] first"
    And the file "plan.board.md" does not contain "- [x] third"
    And task "T-001" in "plan.board.md" has acceptance progress 1 of 3

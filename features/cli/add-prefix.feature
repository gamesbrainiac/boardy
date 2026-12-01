@cli
Feature: Add with id prefix
  `boardy add --prefix` generates the new id from the given prefix, falling back to the board's `id_prefix`.

  Scenario: Add with explicit prefix
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      id_prefix: T
      ---

      ### OPS-1 First ops task
      status: ready

      ### OPS-2 Second ops task
      status: ready
      """
    When I run 'boardy add "Deflake watcher" --prefix OPS --agent a'
    Then the exit code is 0
    And stdout contains "OPS-3"

  Scenario: Add uses board id_prefix
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      id_prefix: OPS
      ---

      ### T-001 Existing task
      status: ready
      """
    When I run 'boardy add "Triage" --agent a'
    Then the exit code is 0
    And stdout contains "OPS-1"

  Scenario: Invalid prefix rejected
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 Existing task
      status: ready
      """
    When I run 'boardy add "X" --prefix 9x --agent a'
    Then the exit code is 2
    And the file "plan.board.md" is unchanged

@cli
Feature: Board discovery, usage errors, init and validate
  Every command resolves its board the same way; `init` creates boards and `validate` reports diagnostics.

  Scenario: Single board in cwd
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 Only task
      status: ready
      """
    When I run "boardy list" without "--file"
    Then the exit code is 0
    And stdout contains "T-001"

  Scenario: Explicit file overrides environment
    Given a board file "a.board.md":
      """
      ---
      boardy: 1
      title: A
      ---

      ### A-001 From a
      status: ready
      """
    And a board file "b.board.md":
      """
      ---
      boardy: 1
      title: B
      ---

      ### B-001 From b
      status: ready
      """
    And the environment has BOARDY_FILE=a.board.md
    When I run "boardy list --file b.board.md"
    Then the exit code is 0
    And stdout contains "B-001"
    And stdout does not contain "A-001"

  Scenario: Ambiguous board
    Given a board file "a.board.md":
      """
      ---
      boardy: 1
      title: A
      ---
      """
    And a board file "b.board.md":
      """
      ---
      boardy: 1
      title: B
      ---
      """
    And the environment variable BOARDY_FILE is unset
    When I run "boardy list"
    Then the exit code is 2
    And stderr contains "a.board.md"
    And stderr contains "b.board.md"

  Scenario: Invalid option
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---
      """
    When I run "boardy list --state sleeping"
    Then the exit code is 2
    And stderr contains "valid states"
    And stderr contains "ready"

  Scenario: Init new board
    When I run "boardy init plan.board.md --title Plan"
    Then the exit code is 0
    And the file "plan.board.md" contains "boardy: 1"
    And the file "plan.board.md" contains "title: Plan"
    When I run "boardy validate --file plan.board.md"
    Then the exit code is 0
    And stdout is empty

  Scenario: Init refuses overwrite
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Original
      ---
      """
    When I run "boardy init plan.board.md"
    Then the exit code is 2
    And the file "plan.board.md" contains "title: Original"
    And the file "plan.board.md" does not contain "title: Plan"

  Scenario: Validate reports errors
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: ready

      ### T-002 Second
      status: ready
      depends: T-099
      """
    When I run "boardy validate"
    Then the exit code is 1
    And stdout contains "plan.board.md:11:"
    And stdout contains "BD031"

  Scenario: Warnings only
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: doing
      """
    When I run "boardy validate"
    Then the exit code is 0
    And stdout contains "BD112"
    And stdout contains "warning"

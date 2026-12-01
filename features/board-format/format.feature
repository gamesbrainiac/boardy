@board-format
Feature: Board file format
  A `.board.md` document starts with YAML frontmatter declaring `boardy: 1`, and parsing then
  serializing an unmodified document reproduces it byte-for-byte.

  Scenario: Minimal valid board
    Given a file "plan.board.md" containing:
      """
      ---
      boardy: 1
      title: Plan
      ---
      """
    When it is parsed
    Then there are no errors
    And the board is titled "Plan"
    And the board has the default columns
    And the board has 0 tasks

  Scenario: Missing frontmatter
    Given a .board.md file with no YAML frontmatter:
      """
      # Plan

      ### T-1 Looks like a task
      status: ready
      """
    When it is parsed
    Then parsing fails with diagnostic BD001 missing-frontmatter at line 1
    And the board has 0 tasks

  Scenario: Unsupported major version
    Given a board:
      """
      ---
      boardy: 2
      title: Future
      ---

      ### T-1 Looks like a task
      status: ready
      """
    When it is parsed
    Then parsing fails with diagnostic BD002 unsupported-version
    And the board has 0 tasks

  Scenario: Round-trip preserves bytes
    Given every document in the conformance corpus
    When each is parsed and serialized without mutation
    Then every output equals its input byte-for-byte

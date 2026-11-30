@board-format
Feature: Board frontmatter
  Frontmatter carries board configuration. Unknown keys are preserved and warned about unless
  they are `x-` extension keys, and malformed YAML is reported without hiding the tasks.

  Scenario: Unknown frontmatter key preserved
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      owner: platform-team
      ---
      """
    When the board is parsed and serialized without mutation
    Then the output is byte-identical to the input
    And validation reports warning BD101 unknown-key for "owner"

  Scenario: Extension key not warned
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      x-orchestrator: claude
      ---
      """
    When it is validated
    Then no warning is reported for "x-orchestrator"

  Scenario: Malformed frontmatter YAML
    Given a board:
      """
      ---
      boardy: 1
      title: [unclosed
      ---

      ### T-1 Still parsed
      status: ready
      """
    When it is parsed
    Then parsing reports error BD003 invalid-frontmatter at line 3
    And the board has 1 task

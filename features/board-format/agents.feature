@board-format
Feature: Agent registry mutations
  Agents register themselves on a board without hand-editing the frontmatter. Registry
  mutations touch only the lines of the `agents` map; every other line stays byte-identical.

  Scenario: Add agent to block-style registry
    Given a board whose frontmatter has a block-style "agents" map with entry "backend-1"
    When agent "qa-1" with model "haiku" is added to the registry
    Then exactly one line is inserted inside the "agents" map
    And every line outside the "agents" map is unchanged
    And registry agent "qa-1" has model "haiku"

  Scenario: Add agent when no registry exists
    Given a board whose frontmatter has no "agents" key
    When agent "qa-1" is added to the registry
    Then an "agents" map containing "qa-1" is added before the closing "---"
    And the task body lines are unchanged

  Scenario: Remove agent
    Given a registry with agents "a" and "b"
    When agent "b" is removed from the registry
    Then the registry contains only "a"
    And every line outside the "agents" map is unchanged

  Scenario: Invalid agent id rejected by mutation
    Given a board whose frontmatter has a block-style "agents" map with entry "backend-1"
    When agent "Bad Id" is added to the registry
    Then the mutation fails with error code "invalid-agent-id"
    And the board is unchanged

  Scenario: Token count parsed
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      agents: { sonnet-1: { model: sonnet, tokens: 1834221 } }
      ---
      """
    When it is parsed
    Then agent "sonnet-1" has tokens 1834221

  Scenario: Token count kept on update
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      agents: { sonnet-1: { model: sonnet, tokens: 500 } }
      ---
      """
    When it is parsed
    And agent "sonnet-1" is updated with role "implementation"
    Then its entry is "sonnet-1: { model: sonnet, role: implementation, tokens: 500 }"

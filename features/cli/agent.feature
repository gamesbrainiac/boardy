@cli
Feature: Agent registry command
  `boardy agent add|remove|list` manage the board's agent registry.

  Scenario: Register an ad-hoc agent
    Given the current time is "2026-11-30T20:00:00Z"
    And a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      agents:
        sonnet-1: { model: sonnet }
      ---

      ### T-001 Orchestrate
      status: doing
      agent: orchestrator
      lease: 2026-11-30T21:00:00Z
      """
    When I run 'boardy agent add orchestrator --role orchestrator --agent orchestrator'
    Then the exit code is 0
    And the file "plan.board.md" contains "orchestrator: { role: orchestrator }"
    When I run 'boardy validate'
    Then stdout does not contain "BD110"

  Scenario: Remove referenced agent refused
    Given the current time is "2026-11-30T20:00:00Z"
    And a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      agents:
        sonnet-1: { model: sonnet }
      ---

      ### T-001 Work
      status: doing
      agent: sonnet-1
      lease: 2026-11-30T21:00:00Z
      """
    When I run 'boardy agent remove sonnet-1 --agent orchestrator'
    Then the exit code is 3
    And stderr contains "T-001"
    And the file "plan.board.md" is unchanged

  Scenario: List agents as JSON
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      agents:
        haiku-1: { model: haiku }
        opus-1: { model: opus }
      ---

      ### T-001 Work
      status: ready
      """
    When I run 'boardy agent list --json'
    Then the exit code is 0
    And the JSON field "data.agents[0].id" equals "haiku-1"
    And the JSON field "data.agents[0].model" equals "haiku"
    And the JSON field "data.agents[1].id" equals "opus-1"
    And the JSON field "data.agents[1].model" equals "opus"
    And the JSON output validates against "schema/cli-output.schema.json"

@board-format
Feature: Columns and agent registry
  Columns map custom ids onto fixed kinds, with sensible defaults. The optional agent
  registry describes the agents that work on the board.

  Scenario: Custom columns
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: todo, kind: backlog }
        - { id: wip, kind: active, wip: 2 }
        - { id: shipped, kind: done }
      ---
      """
    When it is parsed
    Then the board has columns "todo:backlog, wip:active, shipped:done"
    And column "wip" has a wip limit of 2

  Scenario: Default columns
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---
      """
    When it is parsed
    Then the board has columns "backlog:backlog, ready:ready, doing:active, review:review, done:done, cancelled:cancelled"

  Scenario: Invalid column kind
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: todo, kind: backlog }
        - { id: qa, kind: testing }
      ---
      """
    When it is validated
    Then diagnostic BD010 invalid-column-kind is reported at line 6

  Scenario: Invalid column id
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: todo, kind: backlog }
        - { id: In-Progress, kind: active }
      ---
      """
    When it is validated
    Then diagnostic BD011 invalid-column-id is reported at line 6
    And the board has columns "todo:backlog"

  Scenario: Duplicate column id
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: todo, kind: backlog }
        - { id: todo, kind: active }
      ---
      """
    When it is validated
    Then diagnostic BD012 duplicate-column-id is reported at line 6

  Scenario: Agent registry parsed
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      agents: { backend-1: { model: sonnet, role: backend } }
      ---
      """
    When it is parsed
    Then agent "backend-1" has model "sonnet" and role "backend"

  Scenario: Invalid agent id
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      agents: { "Backend 1": { model: sonnet } }
      ---
      """
    When it is validated
    Then diagnostic BD013 invalid-agent-id is reported at line 4

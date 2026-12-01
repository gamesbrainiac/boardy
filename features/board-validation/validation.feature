@board-validation
Feature: Board validation
  Validation reports problems with stable codes, severities and source positions, and
  never stops parsing the unaffected tasks.

  Scenario: Diagnostic includes position
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: todo, kind: backlog }
        - { id: done, kind: done }
      ---

      # Plan

      ## Work

      ### T-001 First
      status: stuck
      """
    When it is validated
    Then the diagnostic has code BD021, severity error, and line 14

  Scenario: One bad task does not hide others
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: ready

      ### T-002 Second
      priority: high

      ### T-003 Third
      status: done
      """
    When it is parsed
    Then the model contains 3 tasks and 1 BD020 diagnostic

  Scenario: Invalid priority
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: ready
      priority: p1
      """
    When it is validated
    Then diagnostic BD041 is reported at line 8
    And the BD041 message mentions "low, medium, high, urgent"

  Scenario: Malformed lease timestamp
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: doing
      agent: backend-1
      lease: tomorrow
      """
    When it is validated
    Then diagnostic BD040 is reported at line 9

  Scenario: Duplicate task IDs
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-004 First
      status: ready

      ### T-004 Again
      status: ready
      """
    When it is validated
    Then the diagnostic has code BD030, severity error, and line 9
    And the BD030 message mentions "line 6"

  Scenario: Unknown dependency
    Given a board:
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
    When it is validated
    Then the diagnostic has code BD031, severity error, and line 11
    And the BD031 message mentions "T-099"

  Scenario: Dependency cycle
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: ready
      depends: T-003

      ### T-002 Second
      status: ready
      depends: T-001

      ### T-003 Third
      status: ready
      depends: T-002
      """
    When it is validated
    Then the diagnostic has code BD032, severity error, and line 8
    And the BD032 message mentions "T-001 → T-003 → T-002 → T-001"

  Scenario: WIP limit exceeded
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      columns:
        - { id: todo, kind: backlog }
        - { id: doing, kind: active, wip: 2 }
        - { id: done, kind: done }
      ---

      ### T-001 First
      status: doing
      agent: backend-1

      ### T-002 Second
      status: doing
      agent: backend-2

      ### T-003 Third
      status: doing
      agent: backend-3
      """
    When it is validated
    Then the diagnostic has code BD111, severity warning, and line 6

  Scenario: Active task without agent
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First
      status: doing
      """
    When it is validated
    Then the diagnostic has code BD112, severity warning, and line 6

  Scenario: Every emitted code is documented
    Given a docs/diagnostics.md fixture missing the "BD001" section
    When doc-check runs against the fixture doc
    Then it fails
    And the output names "BD001"
    When doc-check runs against the real docs/diagnostics.md
    Then doc-check exits with code 0

  Scenario: Negative token count
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      agents: { haiku-1: { tokens: -5 } }
      ---
      """
    When it is validated
    Then error BD044 is reported at that entry's line

  Scenario: Non-numeric token count
    Given a board:
      """
      ---
      boardy: 1
      title: Plan
      agents: { haiku-1: { tokens: lots } }
      ---
      """
    When it is validated
    Then error BD044 is reported at that entry's line

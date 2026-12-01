@dev-workflow
Feature: Spec scenarios are traced to Gherkin scenarios
  The traceability checker joins OpenSpec scenarios to Gherkin scenarios by capability and name.

  Scenario: Every spec scenario has a Gherkin counterpart
    Given a main spec for capability "board-format" with scenarios:
      | Parse a minimal board   |
      | Reject a missing column |
    And a feature file "features/board-format/parse.feature" tagged "@board-format" with scenarios:
      | Parse a minimal board   |
      | Reject a missing column |
    When the traceability check runs
    Then it reports full coverage
    And the traceability exit code is 0

  Scenario: Spec scenario without Gherkin counterpart
    Given a main spec for capability "board-validation" with scenarios:
      | Duplicate task IDs |
    When the traceability check runs
    Then the traceability exit code is non-zero
    And the traceability output lists "board-validation › Duplicate task IDs" as untested

  Scenario: Orphaned Gherkin scenario
    Given a main spec for capability "cli" with scenarios:
      | Print version |
    And a feature file "features/cli/cli.feature" tagged "@cli" with scenarios:
      | Print version      |
      | Imaginary scenario |
    When the traceability check runs
    Then the traceability exit code is non-zero
    And the traceability output lists the orphan at "features/cli/cli.feature:7"

  Scenario: Pending scenarios allowed for active changes
    Given an active change "add-widget" adding to capability "widget" the scenarios:
      | Render a widget |
    When the traceability check runs "pnpm trace" without "--strict"
    Then the traceability exit code is 0
    And the traceability output reports "Render a widget" as pending

  Scenario: Strict mode before archive
    Given an active change "add-widget" adding to capability "widget" the scenarios:
      | Render a widget |
    When the traceability check runs "pnpm trace --strict --change <name>"
    Then the traceability exit code is non-zero
    And the traceability output lists "widget › Render a widget" as untested

  Scenario: Traced scenario that did not run
    Given a main spec for capability "board-format" with scenarios:
      | Parse a minimal board |
    And a feature file "features/board-format/parse.feature" tagged "@board-format" with scenarios:
      | Parse a minimal board |
    And a BDD result report with no passing result for "Parse a minimal board"
    When the traceability check runs with arguments "--results"
    Then the traceability exit code is non-zero
    And the traceability output lists "board-format › Parse a minimal board" as not executed

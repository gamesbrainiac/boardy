@dev-workflow
Feature: Filtered runs keep the full report
  A BDD run restricted by tags, names or paths writes to a partial report the traceability checker never reads.

  Scenario: Tagged run leaves full report intact
    Given a full "pnpm gherkin" run has written "reports/bdd/cucumber-js.json"
    When "pnpm gherkin --tags @board-format" runs
    Then "reports/bdd/cucumber-js.json" is unchanged and the run's results are written to "reports/bdd-partial/cucumber-js.json"

  Scenario: Trace ignores partial reports
    Given a full report where every traced scenario passed, and a partial report in "reports/bdd-partial/" listing one of them as failed
    When "pnpm trace --results" runs
    Then it exits 0

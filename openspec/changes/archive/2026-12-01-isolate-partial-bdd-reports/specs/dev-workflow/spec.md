# Spec Delta

## ADDED Requirements

### Requirement: Filtered runs keep the full report
A BDD run restricted by tags, scenario names, feature paths, grep patterns or a features-directory override SHALL write its results report to a partial location that the traceability checker does not read. The runner's full report SHALL be left untouched. An unfiltered run SHALL write the full report as before.

#### Scenario: Tagged run leaves full report intact
- **GIVEN** a full `pnpm gherkin` run has written `reports/bdd/cucumber-js.json`
- **WHEN** `pnpm gherkin --tags @board-format` runs
- **THEN** `reports/bdd/cucumber-js.json` is unchanged and the run's results are written to `reports/bdd-partial/cucumber-js.json`

#### Scenario: Trace ignores partial reports
- **GIVEN** a full report where every traced scenario passed, and a partial report in `reports/bdd-partial/` listing one of them as failed
- **WHEN** `pnpm trace --results` runs
- **THEN** it exits 0

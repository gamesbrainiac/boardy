@dev-workflow
Feature: Single verification command
  The verify command runs every gate in order and names the first failing step.

  Scenario: All gates pass
    Given a verify run whose steps all pass
    When a contributor runs "pnpm verify"
    Then verify exits with code 0

  Scenario: One gate fails
    Given a verify run whose "typecheck" step fails
    When a contributor runs "pnpm verify"
    Then verify exits non-zero
    And the verify output names the failing step "typecheck"

  Scenario: Coverage drop fails verification
    Given a fixture package "packages/core" with 88% line coverage
    When a contributor runs "pnpm verify" restricted to its coverage step
    Then verify exits non-zero
    And the verify output names the package "packages/core" and the metric "lines"

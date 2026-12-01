@dev-workflow
Feature: Local CI parity
  The local CI runner executes the same job steps as the CI workflow and reflects their exit code.

  Scenario: Local CI run
    Given a local CI step list whose "verify" step fails
    When a contributor runs "pnpm ci:local"
    Then the local CI runner exits non-zero
    And the local CI output names the failing step "verify"

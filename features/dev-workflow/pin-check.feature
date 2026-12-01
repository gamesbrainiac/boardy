@dev-workflow
Feature: Supply-chain guardrails
  The pin checker rejects ranged dependency versions and actions not pinned to a commit SHA.

  Scenario: Unpinned action rejected
    Given a workflow file using "actions/checkout@v4"
    When the pin check runs
    Then it fails
    And the output names "actions/checkout@v4"

  Scenario: Range version rejected
    Given a package.json dependency declared as "^1.2.3"
    When a contributor runs "pnpm verify" restricted to its pin check
    Then it fails
    And the output names "left-pad@^1.2.3"

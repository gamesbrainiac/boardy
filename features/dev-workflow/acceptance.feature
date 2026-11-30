@dev-workflow
Feature: Dev workflow acceptance gates

  Scenario: Undefined step fails the run
    Given a feature file containing a step with no step definition
    When the acceptance tests run
    Then the run exits non-zero and names the undefined step

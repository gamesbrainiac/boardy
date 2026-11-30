@dev-workflow
Feature: Git hooks enforce commit hygiene
  Lefthook runs biome and typecheck before a commit and commitlint on the message.

  Scenario: Non-conventional commit message rejected
    Given a git repository with the Boardy hooks installed
    And a staged file with valid content
    When I commit with the message "did some stuff"
    Then the commit is rejected
    And the output explains the commit message problem

  Scenario: Lint error blocks commit
    Given a git repository with the Boardy hooks installed
    And a staged file with a lint error
    When I commit with the message "feat: add broken file"
    Then the commit is rejected
    And the output reports the lint error

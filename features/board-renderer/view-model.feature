@board-renderer
Feature: Board input and header summary
  The renderer turns a board into a view model; these scenarios exercise it without a browser.

  Scenario: Render from source text
    Given a <boardy-board> source titled "Auth service" with 3 tasks
    When the view model is built from the source
    Then the header shows "Auth service"
    And 3 task cards are in the view model

  Scenario: Board model takes precedence
    Given a board source with tasks "T-001"
    And a board model with tasks "T-007, T-008"
    When the view model is built from both
    Then the view model cards are "T-007, T-008"

  Scenario: Progress excludes cancelled tasks
    Given 10 tasks of which 4 are in a done-kind column and 2 are in a cancelled-kind column
    When the view model is built from the source
    Then the header shows 50% progress

@board-renderer
Feature: Diagnostics display and empty board
  Validation errors appear in a banner while every parseable task still renders.

  Scenario: Partial render with error banner
    Given a board with three tasks where one has no status
    When the board renders
    Then a banner lists BD020 with its line and the parseable tasks are rendered

  Scenario: Fatal parse error
    Given source text with no frontmatter
    When the board renders
    Then the banner lists BD001 and an empty board is shown with no task cards

  Scenario: Empty board message
    Given a valid board with no tasks
    When the board renders
    Then the default columns are shown with an empty-state message

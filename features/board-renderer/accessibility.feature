@board-renderer
Feature: Accessibility
  Cards are keyboard reachable, named for assistive technology and free of serious axe violations.

  Scenario: Keyboard navigation
    Given a board whose first column holds two cards and whose next column holds one
    And focus on the first card of the first column
    When the user presses ArrowDown, then ArrowRight, then Enter
    Then focus moves to the second card, then the first card of the next column, and its drawer opens

  Scenario: Axe audit passes
    Given the board fixture "full"
    When the board is rendered in light and dark mode and axe runs with the drawer closed and open
    Then there are no serious or critical violations

@vscode-extension
Feature: Status bar summary
  A status bar item summarizes the derived task states of the active board.

  Scenario: Counts reflect derived states
    Given a board "status-counts.board.md" with 3 claimed tasks, 5 ready tasks, and 1 task with an expired lease
    When it is the active editor
    Then the status bar item text contains "3 active · 5 ready · 1 stale"

  Scenario: Hidden for non-board editors
    Given the status bar item is visible for "status-counts.board.md"
    When the user focuses "README.md"
    Then the item is hidden

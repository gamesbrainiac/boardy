@vscode-extension
Feature: Preview follows the active board
  A single preview tracks the active board editor and may open automatically.

  Scenario: Switch between boards
    Given an open preview showing "a.board.md"
    When the user focuses an editor for "b.board.md"
    Then the preview shows the board from "b.board.md" and its title becomes "Board: b"

  Scenario: Focusing a non-board file
    Given an open preview showing "a.board.md"
    When the user focuses "README.md"
    Then the preview continues to show "a.board.md"

  Scenario: Auto-open enabled
    Given "boardy.preview.openAutomatically" is true
    When the user opens "plan.board.md"
    Then a board preview opens to the side without a command

  Scenario: Auto-open disabled by default
    Given default settings
    When the user opens "plan.board.md"
    Then no preview opens

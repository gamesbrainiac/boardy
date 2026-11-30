@jetbrains-plugin
Feature: Split editor with preview
  Opening a board shows the text editor beside a board preview, with switchable layouts.

  Scenario: Board opens in split layout
    When a user opens `plan.board.md`
    Then the editor shows the text editor and the board preview side by side

  Scenario: Layout toggle
    Given an open board in split layout
    When the user selects the preview-only layout
    Then only the board preview is visible

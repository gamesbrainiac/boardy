@vscode-extension
Feature: Reveal task in editor
  Activating a card in the preview reveals the task's heading in the source editor.

  Scenario: Card activation reveals heading
    Given an open preview for "reveal.board.md" where T-007's heading is on line 42
    When the preview posts a reveal message for T-007
    Then the source editor is focused with the cursor on line 42 and the line is visible

  Scenario: Reveal for unknown task ignored
    Given an open preview
    When the preview posts a reveal message for T-999, which no longer exists
    Then no editor selection changes and no error is shown

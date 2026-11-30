@jetbrains-plugin
Feature: Reveal task in source
  Clicking a task in the preview moves the text editor caret to its heading; malformed bridge messages are ignored.

  Scenario: Click task reveals line
    Given task T-003's heading is on line 42
    When the renderer emits a reveal event for line 42
    Then the text editor caret is on line 42 and the line is visible

  Scenario: Malformed bridge message ignored
    When the renderer bridge receives `{"type":"eval","code":"..."}`
    Then the message is ignored, the caret does not move, and a debug log entry is written

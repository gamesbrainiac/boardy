@jetbrains-plugin
Feature: Live updates
  The preview re-renders after the document changes, debounced to the latest text.

  Scenario: Unsaved edit updates preview
    Given an open board
    When the user changes a task's `status:` line without saving
    Then the renderer receives the updated text within 300ms

  Scenario: External write updates preview
    Given an open board
    When another process writes a new version of the file to disk
    Then the renderer receives the new file content within 300ms of the IDE detecting the change

  Scenario: Burst of edits debounced
    Given an open board
    When ten edits happen within 50ms
    Then the renderer receives one update containing the final text

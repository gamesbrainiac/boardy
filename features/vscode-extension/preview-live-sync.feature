@vscode-extension
Feature: Preview live sync
  The preview follows unsaved editor changes and on-disk changes to the board file.

  Scenario: Unsaved edit updates preview
    Given an open preview for "plan.board.md"
    When the user changes "status: ready" to "status: doing" for T-002 without saving
    Then within 300 ms the preview's model shows T-002 in column "doing"

  Scenario: Rapid typing is debounced
    Given an open preview
    When 20 edits are made 10 ms apart
    Then the preview receives at most 2 update messages for the burst

  Scenario: Agent writes the file
    Given an open preview for "plan.board.md" with no unsaved edits
    When an external process rewrites the file assigning agent "backend-1" to T-003
    Then the preview's model shows T-003 claimed by "backend-1"

  Scenario: Board file deleted
    Given an open preview for "plan.board.md"
    When the file is deleted on disk
    Then the preview shows a "file deleted" message instead of the board

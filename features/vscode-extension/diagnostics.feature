@vscode-extension
Feature: Problems panel diagnostics
  Core validation diagnostics for board documents appear in the Problems panel.

  Scenario: Error shown in Problems
    # literal-waiver: plan.board.md — plan.board.md is the shared valid fixture; the intentionally invalid board lives in blocked.invalid.board.md
    Given "blocked.invalid.board.md" contains a task with "status: blocked" on line 14 and no "blocked" column
    When the document is opened
    Then the Problems panel shows an error with code BD021 on line 14 with source "boardy"

  Scenario: Diagnostics cleared after fix
    Given a document "blocked.invalid.board.md" showing a BD021 error
    When the user corrects the status to a valid column id
    Then the BD021 diagnostic disappears

  Scenario: Diagnostics cleared on close
    Given a document "blocked.invalid.board.md" with diagnostics in the Problems panel
    When the document is closed
    Then its Boardy diagnostics are removed

  Scenario: Board-only features ignore plain markdown
    Given an open file "README.md" that is not a board
    When the extension is active
    Then no Boardy diagnostics are reported for it

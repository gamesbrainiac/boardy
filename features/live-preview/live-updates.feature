@live-preview
Feature: Live updates
  `boardy view` pushes file changes to open pages over Server-Sent Events, and survives the
  file being deleted and recreated.

  Scenario: Page updates on file change
    Given a board file "plan.board.md" with T-001 in "ready"
    And a browser showing "plan.board.md"
    When the file is rewritten atomically with T-001 in "doing"
    Then within 500ms the page shows T-001 in the "doing" column
    And the page was not reloaded

  Scenario: File deleted then restored
    Given a board file "plan.board.md" with T-001 in "ready"
    And a browser showing "plan.board.md"
    When the file is deleted
    Then the page shows the "file not found" notice
    And the page still shows T-001 in the "ready" column
    When the file is recreated with T-001 in "doing"
    Then within 500ms the page shows T-001 in the "doing" column
    And the "file not found" notice is gone
    And the page was not reloaded

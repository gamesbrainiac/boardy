@board-renderer
Feature: Stable view across updates
  Updates preserve the scroll position, the open detail drawer and keyboard focus, and a
  200-task board re-renders quickly.

  Scenario: Open drawer survives update
    Given the detail drawer for T-003 is open
    And the page is scrolled and the T-003 card's reveal button has focus
    When an update changes T-003's status
    Then the drawer remains open and shows the new status
    And the scroll position and the focus on T-003 are unchanged

  Scenario: Drawer closes when task removed
    Given the detail drawer for T-003 is open
    When an update removes T-003
    Then the drawer closes without error

  Scenario: Large board update performance
    Given a rendered 200-task board
    When an update changing one task's status is applied
    Then the re-render completes in under 50ms

  Scenario: Large board views render fast
    Given the 200-task performance fixture with dependencies and 3 log entries per task
    When each of the timeline and graph views renders
    Then each median render time is under 100 ms

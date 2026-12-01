@board-renderer
Feature: View switcher
  The board offers board, timeline and graph views through a tab control and a view attribute.

  Scenario: Switch to timeline
    Given a rendered board showing the "board" view
    When the user activates the "Timeline" tab
    Then the "timeline" view is shown and a boardy-view-change event is dispatched with view "timeline"

  Scenario: Host selects view
    Given the host sets the attribute view="graph"
    When the board renders
    Then the "graph" view is shown and the "Graph" tab is selected

  Scenario: Unknown view falls back
    Given the host sets the attribute view="kanban3d"
    When the board renders
    Then the "board" view is shown

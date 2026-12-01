@board-renderer
Feature: Dependency graph
  The graph view draws tasks as nodes and dependencies as edges in layers, and highlights the critical path.

  Scenario: Layers follow dependencies
    Given T-002 depends on T-001, and T-003 depends on T-002
    When the graph view renders
    Then T-001, T-002, and T-003 are in layers 0, 1, and 2

  Scenario: Critical path highlighted
    Given chains T-001 → T-002 → T-003 and T-004 → T-005, none of them done
    When the graph view renders
    Then T-001, T-002, and T-003 are marked as on the critical path, and T-004 and T-005 are not

  Scenario: Done tasks break the critical path
    Given chain T-001 → T-002 → T-003 where T-001 is done
    When the graph view renders
    Then only T-002 and T-003 are marked as on the critical path

  Scenario: No chain means no critical path
    Given tasks T-001 and T-002 with no dependencies, neither done
    When the graph view renders
    Then no node is marked as on the critical path

  Scenario: Cycle drawn safely
    Given T-001 depends on T-002 and T-002 depends on T-001
    When the graph view renders
    Then both nodes are drawn, one edge is marked as a cycle edge, and no error is thrown

  Scenario: Node opens drawer
    Given the graph view with node T-003 focused
    When the user presses Enter
    Then the detail drawer for T-003 opens

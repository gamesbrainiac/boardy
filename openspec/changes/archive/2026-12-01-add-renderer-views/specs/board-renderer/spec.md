# Spec Delta

## ADDED Requirements

### Requirement: View switcher
The component SHALL offer the views `board`, `timeline`, and `graph`, selected through a `view` property or attribute (default `board`) and through a keyboard-accessible tab control. Changing the view through the control SHALL dispatch a bubbling, composed `boardy-view-change` event with detail `{ view }`. An unknown `view` value SHALL fall back to `board`.

#### Scenario: Switch to timeline
- **GIVEN** a rendered board showing the `board` view
- **WHEN** the user activates the "Timeline" tab
- **THEN** the timeline view is shown and a `boardy-view-change` event is dispatched with view "timeline"

#### Scenario: Host selects view
- **GIVEN** the host sets the attribute `view="graph"`
- **WHEN** the board renders
- **THEN** the graph view is shown and the "Graph" tab is selected

#### Scenario: Unknown view falls back
- **GIVEN** the host sets the attribute `view="kanban3d"`
- **WHEN** the board renders
- **THEN** the board view is shown

### Requirement: Swimlanes
The board view SHALL support lanes grouped by `none` (the default), `group`, or `agent`, chosen with a keyboard-accessible control. Each lane SHALL render every column, in order. Tasks without the grouping field SHALL go in a lane labelled "(none)", which is placed last. Lanes SHALL be ordered by the first appearance of their key in the file.

#### Scenario: Lanes by agent
- **GIVEN** tasks T-001 and T-003 with agent `a`, T-002 with agent `b`, and T-004 with no agent
- **WHEN** lanes are set to `agent`
- **THEN** the lanes appear in the order `a`, `b`, "(none)", and lane `a` contains T-001 and T-003

#### Scenario: Lanes by group keep columns
- **GIVEN** a board with columns todo, doing, and done, and tasks in groups `api` and `ui`
- **WHEN** lanes are set to `group`
- **THEN** both lanes show the columns todo, doing, and done in that order

### Requirement: Activity timeline
The timeline view SHALL list every task Log entry from the whole board, newest first. Each entry SHALL show the timestamp, a relative time computed from `now`, the agent, the task id, and the message. Entries SHALL be separated by UTC day. The view SHALL offer filters by agent and by group. Activating an entry SHALL open that task's detail drawer. Malformed log lines SHALL be excluded.

#### Scenario: Merged newest first
- **GIVEN** T-001 logged at 2026-11-30T21:04:00Z and T-002 logged at 2026-11-30T22:10:00Z
- **WHEN** the timeline view renders
- **THEN** the T-002 entry appears before the T-001 entry

#### Scenario: Relative time
- **GIVEN** an entry logged at 2026-11-30T21:04:00Z and `now` set to 2026-11-30T21:34:00Z
- **WHEN** the timeline view renders
- **THEN** the entry shows "30m ago"

#### Scenario: Filter by agent
- **GIVEN** log entries by agents `a` and `b`
- **WHEN** the agent filter is set to `b`
- **THEN** only entries by `b` are listed

#### Scenario: Entry opens drawer
- **GIVEN** a timeline entry for T-002
- **WHEN** the user activates it
- **THEN** the detail drawer for T-002 opens

### Requirement: Dependency graph
The graph view SHALL draw tasks as nodes and `depends` as edges, from a dependency to its dependent, in a layered left-to-right layout. Nodes SHALL be styled by derived state. The view SHALL highlight the critical path: the longest chain, by task count, of not-done tasks connected by dependencies, when that chain has at least two tasks. Nodes SHALL be keyboard-focusable in layer order, and activating a node SHALL open its drawer. Edges to unknown ids SHALL be omitted.

#### Scenario: Layers follow dependencies
- **GIVEN** T-002 depends on T-001, and T-003 depends on T-002
- **WHEN** the graph view renders
- **THEN** T-001, T-002, and T-003 are in layers 0, 1, and 2

#### Scenario: Critical path highlighted
- **GIVEN** chains T-001 → T-002 → T-003 and T-004 → T-005, none of them done
- **WHEN** the graph view renders
- **THEN** T-001, T-002, and T-003 are marked as on the critical path, and T-004 and T-005 are not

#### Scenario: Done tasks break the critical path
- **GIVEN** chain T-001 → T-002 → T-003 where T-001 is done
- **WHEN** the graph view renders
- **THEN** only T-002 and T-003 are marked as on the critical path

#### Scenario: No chain means no critical path
- **GIVEN** tasks T-001 and T-002 with no dependencies, neither done
- **WHEN** the graph view renders
- **THEN** no node is marked as on the critical path

#### Scenario: Cycle drawn safely
- **GIVEN** T-001 depends on T-002 and T-002 depends on T-001
- **WHEN** the graph view renders
- **THEN** both nodes are drawn, one edge is marked as a cycle edge, and no error is thrown

#### Scenario: Node opens drawer
- **GIVEN** the graph view with node T-003 focused
- **WHEN** the user presses Enter
- **THEN** the detail drawer for T-003 opens

### Requirement: View performance
Each new view SHALL render a 200-task board, whose tasks all have dependencies and log entries, within 100 ms. The figure is the median of 5 runs, and the allowance doubles when `CI=true`.

#### Scenario: Large board views render fast
- **GIVEN** the 200-task performance fixture with dependencies and 3 log entries per task
- **WHEN** each of the timeline and graph views renders
- **THEN** each median render time is under 100 ms

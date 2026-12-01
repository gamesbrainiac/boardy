# board-renderer Specification

## Purpose

Defines the read-only `<boardy-board>` web component that renders a `.board.md` board in any browser or IDE webview. It shows humans which agent works on which task, what remains, and what is blocked or stale.

## Requirements

### Requirement: Board input
The component SHALL accept either a `source` property (markdown text, parsed with the board-format rules) or a `board` property (a parsed model). When both are set, `board` SHALL take precedence. An optional `now` property SHALL override the clock used for derived states.

#### Scenario: Render from source text
- **GIVEN** a `<boardy-board>` element
- **WHEN** its `source` is set to a board with title "Auth service" and 3 tasks
- **THEN** the header shows "Auth service" and 3 task cards are rendered

#### Scenario: Board model takes precedence
- **GIVEN** an element with both `source` and `board` set to different boards
- **WHEN** it renders
- **THEN** the tasks of the `board` model are shown

### Requirement: Read-only rendering
The component SHALL NOT modify the board. It SHALL NOT offer any control that edits tasks, fields, or files, and it SHALL NOT emit events that request mutations.

#### Scenario: No edit affordances
- **GIVEN** a rendered board
- **WHEN** a user activates, drags, or double-clicks a card
- **THEN** no task data changes and no mutation event is emitted

### Requirement: Host update protocol
The IIFE bundle SHALL expose `window.boardy.update(text, { uri? })`, which updates the first `<boardy-board>` on the page. It SHALL also accept `window` messages of shape `{ type: "boardy/update", text, uri? }`. Messages of any other shape SHALL be ignored.

#### Scenario: Update via global function
- **GIVEN** a page with the IIFE bundle and a rendered board with 3 tasks
- **WHEN** the host calls `window.boardy.update` with a board containing 4 tasks
- **THEN** 4 task cards are rendered

#### Scenario: Update via postMessage
- **GIVEN** a page with the IIFE bundle and a rendered board
- **WHEN** the window receives message `{ type: "boardy/update", text }` with a new board
- **THEN** the new board is rendered

#### Scenario: Unrelated message ignored
- **GIVEN** a rendered board
- **WHEN** the window receives message `{ type: "other", text: "x" }`
- **THEN** the rendered board is unchanged

### Requirement: Reveal in source
Activating a card's "reveal in source" action SHALL dispatch a bubbling, composed `boardy-reveal` CustomEvent with detail `{ taskId, line, uri? }`, where `line` is the 1-based line of the task heading. The IIFE bundle SHALL also forward it to hosts as postMessage `{ type: "boardy/reveal", taskId, line, uri? }` to `window.parent` and to an acquired VS Code API when present.

#### Scenario: Reveal event emitted
- **GIVEN** task T-003 whose heading is on line 22
- **WHEN** the user activates T-003's reveal action
- **THEN** a `boardy-reveal` event is dispatched with taskId "T-003" and line 22

### Requirement: Periodic re-derivation
When `now` is not set, the component SHALL recompute derived states at least every 30 seconds without new input, so leases that expire are shown as stale.

#### Scenario: Lease expires while idle
- **GIVEN** a board whose task T-001 has lease 2026-11-30T21:00:00Z, rendered at 2026-11-30T20:59:50Z as `claimed`
- **WHEN** the clock advances 40 seconds with no new input
- **THEN** T-001 shows derived state `stale`

### Requirement: Header summary
The header SHALL show the board title, the count of tasks per derived state (ready, blocked, claimed, stale, done, idle), and overall progress as the percentage of tasks in done-kind columns, excluding cancelled tasks from the denominator.

#### Scenario: Progress excludes cancelled tasks
- **GIVEN** 10 tasks of which 4 are in a done-kind column and 2 are in a cancelled-kind column
- **WHEN** the board renders
- **THEN** the header shows 50% progress

### Requirement: Columns
Columns SHALL render in frontmatter order, labelled with `name` or else `id`. Each column SHALL show its task count, and when `wip` is set, `count/wip` with a warning style when count exceeds wip. Tasks SHALL appear in document order within their column. Tasks whose status is not a known column SHALL appear in an "Unknown status" column.

#### Scenario: WIP exceeded indicator
- **GIVEN** column doing with wip 2 holding 3 tasks
- **WHEN** the board renders
- **THEN** the column header shows "3/2" with the WIP-exceeded warning style

#### Scenario: Unknown status column
- **GIVEN** a task with `status: limbo` on a board without a `limbo` column
- **WHEN** the board renders
- **THEN** the task appears in an "Unknown status" column after the defined columns

### Requirement: Task cards
Each card SHALL show the task id, title, derived-state badge (ready, blocked, claimed, stale), priority, group, acceptance progress (e.g. "2/3"), and the ids of unsatisfied dependencies. When the task has an agent, the card SHALL show an agent chip with initials, a color derived deterministically from the agent id, and the agent's model when known.

#### Scenario: Claimed card shows agent chip
- **GIVEN** task T-003 with agent backend-1, registry model sonnet, and a future lease
- **WHEN** the board renders
- **THEN** T-003's card shows a `claimed` badge and an agent chip "B1" with model "sonnet"

#### Scenario: Blocked card lists blockers
- **GIVEN** task T-005 depending on T-003 (active) and T-001 (done)
- **WHEN** the board renders
- **THEN** T-005's card shows a `blocked` badge and lists "T-003" as blocking

#### Scenario: Agent color is deterministic
- **GIVEN** the agent id "backend-1"
- **WHEN** its chip color is computed in two separate renders
- **THEN** both renders produce the same color

### Requirement: Task detail drawer
Opening a card SHALL show a detail drawer with the task's fields, its body rendered as markdown, the acceptance checklist (read-only), and log entries newest first.

#### Scenario: Log shown newest first
- **GIVEN** a task with log entries at 21:04 and 21:30
- **WHEN** its detail drawer is opened
- **THEN** the 21:30 entry is listed before the 21:04 entry

### Requirement: Content sanitization
Markdown and text from the board SHALL never be injected as raw HTML. Raw HTML in task bodies SHALL be rendered as escaped text, and links SHALL only be rendered for `http`, `https`, and `mailto` schemes.

#### Scenario: Script in task body is inert
- **GIVEN** a task body containing `<img src=x onerror=alert(1)>` and `<script>alert(1)</script>`
- **WHEN** its detail drawer is opened
- **THEN** the markup is shown as literal text and no script executes

#### Scenario: javascript link not rendered
- **GIVEN** a task body containing `[click](javascript:alert(1))`
- **WHEN** its detail drawer is opened
- **THEN** no link with a `javascript:` URL exists in the DOM

### Requirement: Agent roster
A roster sidebar SHALL list every agent in the registry plus every agent referenced by a task. Each entry SHALL show agent id, name, role and model when known, current task ids, and a status: `active` when it holds a non-stale claim, `stale` when all its claims are stale, otherwise `idle`.

#### Scenario: Roster includes unregistered agents
- **GIVEN** a registry with backend-1 and a task claimed by frontend-2
- **WHEN** the board renders
- **THEN** the roster lists both backend-1 and frontend-2

#### Scenario: Roster status reflects leases
- **GIVEN** backend-1 holds T-003 with an expired lease and no other claims, and backend-2 holds nothing
- **WHEN** the board renders
- **THEN** backend-1 shows status `stale` with current task T-003 and backend-2 shows `idle`

### Requirement: Diagnostics display
When validation reports errors, the component SHALL show a banner listing each error's code, message, and line, and SHALL still render every task it could parse. Warnings SHALL be shown as a collapsed count that expands to the list.

#### Scenario: Partial render with error banner
- **GIVEN** a board with three tasks where one has no status
- **WHEN** the board renders
- **THEN** a banner lists BD020 with its line and the parseable tasks are rendered

#### Scenario: Fatal parse error
- **GIVEN** source text with no frontmatter
- **WHEN** the board renders
- **THEN** the banner lists BD001 and an empty board is shown with no task cards

### Requirement: Empty board
A board with zero tasks SHALL render its columns and an empty-state message.

#### Scenario: Empty board message
- **GIVEN** a valid board with no tasks
- **WHEN** it renders
- **THEN** the default columns are shown with an empty-state message

### Requirement: Stable view across updates
Updates SHALL preserve the scroll position, the open detail drawer (when its task still exists), and keyboard focus (when the focused task still exists). Re-rendering a 200-task board after an update SHALL complete within 50ms.

#### Scenario: Open drawer survives update
- **GIVEN** the detail drawer for T-003 is open
- **WHEN** an update changes T-003's status
- **THEN** the drawer remains open and shows the new status

#### Scenario: Drawer closes when task removed
- **GIVEN** the detail drawer for T-003 is open
- **WHEN** an update removes T-003
- **THEN** the drawer closes without error

#### Scenario: Large board update performance
- **GIVEN** a rendered 200-task board
- **WHEN** an update changing one task's status is applied
- **THEN** the re-render completes in under 50ms

### Requirement: Theming
All colors, fonts, and spacing SHALL come from CSS custom properties (`--boardy-*`) with light and dark defaults that follow `prefers-color-scheme`. When VS Code theme variables (`--vscode-*`) are present, the defaults SHALL map from them.

#### Scenario: Dark mode default
- **GIVEN** the page reports `prefers-color-scheme: dark` and no host variables
- **WHEN** the board renders
- **THEN** the dark palette is applied

#### Scenario: VS Code theme mapping
- **GIVEN** the document defines `--vscode-editor-background: #123456`
- **WHEN** the board renders
- **THEN** the board background is #123456

### Requirement: Public theme tokens
The renderer SHALL treat these tokens as a stable public contract that hosts may set: `--boardy-bg`, `--boardy-fg`, `--boardy-muted`, `--boardy-accent`, `--boardy-border`, `--boardy-font-family`, `--boardy-font-size`. A host-set token SHALL override both the defaults and the `--vscode-*` mapping.

#### Scenario: Host token overrides default
- **GIVEN** the host sets `--boardy-accent: #ff8800` on the document root
- **WHEN** the board renders
- **THEN** accent-colored elements use #ff8800

### Requirement: No network access
The component and bundles SHALL NOT make any network requests, including fonts, images, or telemetry. Images referenced in task bodies SHALL NOT be loaded.

#### Scenario: Zero network requests
- **GIVEN** the corpus full-featured board, including image and link markdown
- **WHEN** it is rendered and every drawer is opened
- **THEN** no network request is made beyond loading the harness page and bundle

### Requirement: CSP compatibility
The bundle SHALL run under a Content Security Policy of `default-src 'none'; script-src 'nonce-<n>'; style-src 'nonce-<n>' 'unsafe-inline'` with no `eval`, `new Function`, or inline event handlers.

#### Scenario: Renders under strict CSP
- **GIVEN** a page serving the IIFE bundle with the strict CSP
- **WHEN** a board is rendered
- **THEN** it renders and no CSP violation is reported

### Requirement: Accessibility
Cards SHALL be keyboard reachable in column order, with arrow keys moving between cards and columns, Enter opening the drawer, and Escape closing it. Cards, badges, and the roster SHALL have accessible names. axe SHALL report zero serious or critical violations.

#### Scenario: Keyboard navigation
- **GIVEN** focus on the first card of the first column
- **WHEN** the user presses ArrowDown, then ArrowRight, then Enter
- **THEN** focus moves to the second card, then the first card of the next column, and its drawer opens

#### Scenario: Axe audit passes
- **GIVEN** the full-featured fixture board rendered in light and dark mode
- **WHEN** axe runs
- **THEN** there are no serious or critical violations

### Requirement: Bundle size budget
The IIFE bundle including CSS SHALL be at most 90 KB gzipped. Exceeding the budget SHALL fail `pnpm verify`.

#### Scenario: Budget exceeded fails verify
- **GIVEN** a renderer build whose gzipped IIFE bundle is 95 KB
- **WHEN** the size check runs
- **THEN** it exits non-zero and reports the size and the 90 KB budget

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

### Requirement: Graph replay mode
The graph view SHALL offer a "Replay" control that enters replay mode, and an "Exit replay" control that returns to the live state. In replay mode the graph and the header counts SHALL show the board as of the current step, and the header SHALL be labelled "Replaying". Before the first event, tasks with known history are "not started", and tasks with unknown history are shown as done and labelled "finished before history began".

#### Scenario: Replay starts before history
- **GIVEN** T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`, and T-002 done with no Log section
- **WHEN** the user activates "Replay" in the graph view
- **THEN** T-001 is shown as not started and T-002 is shown as done with the label "finished before history began"

#### Scenario: Header follows replay
- **GIVEN** replay mode at the step where T-001 is claimed by `a`, while T-001 is done on the live board
- **WHEN** the header renders
- **THEN** the header counts show 1 claimed and 0 done for T-001's state, and the header is labelled "Replaying"

#### Scenario: Exit returns to live
- **GIVEN** replay mode at its first step
- **WHEN** the user activates "Exit replay"
- **THEN** the graph shows the live states again and the replay controls are hidden

### Requirement: Replay stepping
Each step SHALL apply exactly one history event. A readout SHALL show the step number, the event's timestamp, and a description such as "T-001 claimed by a". The node states and the critical path SHALL be recomputed from the replayed states at every step. Stepping back SHALL undo exactly one event.

#### Scenario: Stepping applies transitions
- **GIVEN** replay mode for T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`
- **WHEN** the user steps forward once
- **THEN** T-001 is shown as claimed by `a` and the readout shows 2026-11-30T21:00:00Z and "T-001 claimed by a"

#### Scenario: Step back undoes one event
- **GIVEN** replay mode at the step after T-001 is done
- **WHEN** the user steps back once
- **THEN** T-001 is shown as claimed again

#### Scenario: Critical path follows replay
- **GIVEN** chain T-001 → T-002 → T-003 where each task has a `claimed` then `done` history in that order
- **WHEN** replay reaches the step where T-001 is done
- **THEN** only T-002 and T-003 are marked as on the critical path

### Requirement: Replay playback
Play SHALL advance one step every 600 ms at 1×, 300 ms at 2×, and 150 ms at 4×. Playback SHALL pause automatically at the last step. A scrubber SHALL jump to any step. Space SHALL toggle play, and ArrowLeft and ArrowRight SHALL step, when the replay controls have focus. Under `prefers-reduced-motion: reduce`, node state changes SHALL NOT animate, but playback SHALL still advance.

#### Scenario: Play advances at speed
- **GIVEN** replay mode at step 0 of a history with 10 events and speed 2×
- **WHEN** the user plays and 900 ms elapse
- **THEN** the readout shows step 3

#### Scenario: Play stops at the end
- **GIVEN** replay mode with 2 events, playing at 4×
- **WHEN** 1000 ms elapse
- **THEN** the replay is paused at step 2

#### Scenario: Scrubber jumps to a step
- **GIVEN** replay mode with 10 events
- **WHEN** the user moves the scrubber to step 7
- **THEN** the readout shows step 7 and the graph shows the state after 7 events

#### Scenario: Keyboard controls replay
- **GIVEN** replay mode with focus on the replay controls
- **WHEN** the user presses Space and then ArrowRight
- **THEN** playback starts, and the ArrowRight press advances one step

#### Scenario: Reduced motion disables replay animation
- **GIVEN** the page reports `prefers-reduced-motion: reduce`
- **WHEN** a replay step changes a node's state
- **THEN** the node has no CSS transition duration

### Requirement: Roster token usage
Each roster entry whose agent has a recorded `tokens` count SHALL show it in compact form, followed by "tokens":
- under 1,000: the exact number;
- under 1,000,000: thousands to one decimal place with a `k`, with a trailing `.0` dropped;
- otherwise: millions to one decimal place with an `M`, with a trailing `.0` dropped.

The exact count SHALL appear in the entry's accessible name. Entries with no recorded count SHALL show no token figure.

#### Scenario: Compact token figure
- **GIVEN** agents `haiku-1` with tokens 950, `sonnet-1` with tokens 12340, and `opus-1` with tokens 1834221
- **WHEN** the roster renders
- **THEN** they show "950 tokens", "12.3k tokens", and "1.8M tokens"

#### Scenario: Exact count for assistive technology
- **GIVEN** agent `opus-1` with tokens 1834221
- **WHEN** the roster renders
- **THEN** the `opus-1` entry's accessible name includes "1,834,221 tokens"

#### Scenario: No usage recorded
- **GIVEN** agent `orchestrator` with no tokens field
- **WHEN** the roster renders
- **THEN** the `orchestrator` entry shows no token figure

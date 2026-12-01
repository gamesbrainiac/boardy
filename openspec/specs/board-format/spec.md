# board-format Specification

## Purpose

Defines the `.board.md` document format: a markdown file that encodes one kanban board of tasks for AI agents. It has precise syntax, semantics, derived states, and lossless round-trip behavior that every Boardy tool shares.

## Requirements

### Requirement: Board file identification
A board document SHALL be a UTF-8 markdown file whose name ends in `.board.md`. It SHALL start with YAML frontmatter containing `boardy: <major version>`. The only supported major version SHALL be `1`.

#### Scenario: Minimal valid board
- **GIVEN** a file `plan.board.md` containing only frontmatter `boardy: 1` and `title: Plan`
- **WHEN** it is parsed
- **THEN** parsing succeeds with a board titled "Plan", the default columns, and zero tasks

#### Scenario: Missing frontmatter
- **GIVEN** a `.board.md` file with no YAML frontmatter
- **WHEN** it is parsed
- **THEN** parsing fails with diagnostic `BD001 missing-frontmatter` at line 1

#### Scenario: Malformed frontmatter YAML
- **GIVEN** a board whose frontmatter is not valid YAML
- **WHEN** it is parsed
- **THEN** parsing reports error `BD003 invalid-frontmatter` at the offending line and still parses the tasks in the document body

#### Scenario: Unsupported major version
- **GIVEN** a board with frontmatter `boardy: 2`
- **WHEN** it is parsed
- **THEN** parsing fails with diagnostic `BD002 unsupported-version`

### Requirement: Board frontmatter
Frontmatter SHALL support `boardy` (required), `title` (required string), `columns`, `agents`, `lease` (default lease duration, e.g. `30m`, `2h`; default `30m`), and `id_prefix` (default `T`). Unknown keys SHALL be preserved and reported as warnings unless prefixed `x-`.

#### Scenario: Unknown frontmatter key preserved
- **GIVEN** frontmatter containing `owner: platform-team`
- **WHEN** the board is parsed and serialized without mutation
- **THEN** the output is byte-identical to the input
- **AND** validation reports warning `BD101 unknown-key` for `owner`

#### Scenario: Extension key not warned
- **GIVEN** frontmatter containing `x-orchestrator: claude`
- **WHEN** the board is validated
- **THEN** no warning is reported for `x-orchestrator`

### Requirement: Columns with semantic kinds
`columns` SHALL be an ordered list of `{ id, kind, name?, wip? }`. `kind` SHALL be one of `backlog`, `ready`, `active`, `review`, `done`, `cancelled`. Column ids SHALL be unique and match `[a-z][a-z0-9-]*`. When `columns` is omitted, the default SHALL be backlog, ready, doing (active), review, done, cancelled, with kinds equal to ids except `doing`.

#### Scenario: Custom columns
- **GIVEN** columns `todo:backlog`, `wip:active` (wip limit 2), and `shipped:done`
- **WHEN** the board is parsed
- **THEN** the board has three columns in that order with the given kinds and limit

#### Scenario: Default columns
- **GIVEN** a board without a `columns` key
- **WHEN** it is parsed
- **THEN** the columns are backlog, ready, doing, review, done, cancelled with kinds backlog, ready, active, review, done, cancelled

#### Scenario: Invalid column kind
- **GIVEN** a column `{ id: qa, kind: testing }`
- **WHEN** the board is validated
- **THEN** validation reports error `BD010 invalid-column-kind` at that column's line

#### Scenario: Invalid column id
- **GIVEN** a column `{ id: In-Progress, kind: active }`
- **WHEN** the board is validated
- **THEN** validation reports error `BD011 invalid-column-id` at that column's line and the column is ignored

#### Scenario: Duplicate column id
- **GIVEN** two columns with id `todo`
- **WHEN** the board is validated
- **THEN** validation reports error `BD012 duplicate-column-id` at the second column's line

### Requirement: Agent registry
`agents` SHALL be an optional map from agent id (`[a-z0-9][a-z0-9_-]*`) to `{ model?, role?, name? }`. When a non-empty registry is present, task `agent` values not in it SHALL produce warning `BD110 unknown-agent`.

#### Scenario: Agent registry parsed
- **GIVEN** `agents: { backend-1: { model: sonnet, role: backend } }`
- **WHEN** the board is parsed
- **THEN** agent `backend-1` has model "sonnet" and role "backend"

#### Scenario: Invalid agent id
- **GIVEN** `agents: { "Backend 1": { model: sonnet } }`
- **WHEN** the board is validated
- **THEN** validation reports error `BD013 invalid-agent-id` at that entry's line

### Requirement: Task heading syntax
Each task SHALL start with a level-3 heading `### <ID> <title>`. `<ID>` SHALL match `[A-Za-z][A-Za-z0-9]*-[0-9]+` and be unique within the board. A task SHALL extend until the next level-2 or level-3 heading or end of file. Level-1 and level-2 headings SHALL carry no task semantics and SHALL be preserved.

#### Scenario: Task parsed from heading
- **GIVEN** a line `### T-003 Implement JWT refresh` followed by `status: doing`
- **WHEN** the board is parsed
- **THEN** a task with id "T-003", title "Implement JWT refresh", and status "doing" exists

#### Scenario: Level-3 heading without an ID
- **GIVEN** a line `### Notes` in the document body
- **WHEN** the board is validated
- **THEN** validation reports warning `BD102 heading-not-task` and the heading is preserved as body content of the preceding section

#### Scenario: Section headings ignored
- **GIVEN** a `## Sprint 1` heading followed by two tasks
- **WHEN** the board is parsed
- **THEN** both tasks are parsed and no task has semantics derived from "Sprint 1"

### Requirement: Task field block
The lines directly after a task heading, up to the first blank line, SHALL be a field block of `key: value` lines with keys matching `[a-z][a-z0-9_-]*`. Recognised fields SHALL be `status` (required, a column id), `agent`, `lease` (ISO-8601 UTC timestamp), `depends` (comma-separated task IDs), `group`, `priority` (`low|medium|high|urgent`), `tags` (comma-separated), `created`, and `updated` (ISO-8601 UTC). Unknown fields SHALL be preserved.

#### Scenario: Full field block
- **GIVEN** a task with fields status doing, agent backend-1, lease 2026-11-30T21:34:00Z, depends "T-001, T-002", group auth, priority high, and tags "api, security"
- **WHEN** the board is parsed
- **THEN** the task exposes each field with list fields split and trimmed

#### Scenario: Missing status
- **GIVEN** a task heading followed directly by `agent: backend-1`
- **WHEN** the board is validated
- **THEN** validation reports error `BD020 missing-status` at the heading line

#### Scenario: Unknown status
- **GIVEN** a task with `status: blocked` on a board without a `blocked` column
- **WHEN** the board is validated
- **THEN** validation reports error `BD021 unknown-status` listing valid column ids

### Requirement: Task body sections
After the field block, the task body SHALL be free markdown. A line exactly `Acceptance:` SHALL begin an acceptance checklist of `- [ ]` / `- [x]` items. A line exactly `Log:` SHALL begin a log of entries `- <ISO-8601 UTC timestamp> <agent-id>: <message>`. Each section ends at the first line that is not a list item or continuation.

#### Scenario: Acceptance progress
- **GIVEN** a task whose Acceptance section has 3 items, 2 checked
- **WHEN** the board is parsed
- **THEN** the task's acceptance progress is 2 of 3

#### Scenario: Log entries parsed
- **GIVEN** a task Log line `- 2026-11-30T21:04:00Z backend-1: claimed`
- **WHEN** the board is parsed
- **THEN** the task has a log entry with that timestamp, agent "backend-1", and message "claimed"

#### Scenario: Malformed log entry
- **GIVEN** a Log line `- yesterday: did stuff`
- **WHEN** the board is validated
- **THEN** validation reports warning `BD103 malformed-log-entry` and the line is preserved

### Requirement: Dependencies
A task SHALL be considered unblocked only when every task in its `depends` list is in a column of kind `done`. Dependencies on a `cancelled` task SHALL NOT be satisfied.

#### Scenario: Dependency satisfied
- **GIVEN** T-002 depends on T-001 and T-001 is in a `done`-kind column
- **WHEN** derived states are computed
- **THEN** T-002 is not blocked

#### Scenario: Dependency on cancelled task
- **GIVEN** T-002 depends on T-001 and T-001 is in a `cancelled`-kind column
- **WHEN** derived states are computed
- **THEN** T-002 is blocked

### Requirement: Derived task states
Every tool SHALL compute the same derived state for each task, at a given time `now`. The first matching rule wins: `done` if its column kind is done or cancelled; `stale` if it has an agent and a lease earlier than `now`; `claimed` if it has an agent; `blocked` if any dependency is unsatisfied; `ready` if its column kind is backlog or ready; otherwise `idle`.

#### Scenario: Ready task
- **GIVEN** an unassigned task in a `ready`-kind column whose dependencies are all done
- **WHEN** derived states are computed
- **THEN** its derived state is `ready`

#### Scenario: Stale claim
- **GIVEN** a task with agent backend-1 and lease 2026-11-30T21:00:00Z
- **WHEN** derived states are computed at 2026-11-30T21:30:00Z
- **THEN** its derived state is `stale`

#### Scenario: Blocked task
- **GIVEN** an unassigned backlog task depending on a task in an `active`-kind column
- **WHEN** derived states are computed
- **THEN** its derived state is `blocked`

### Requirement: Lossless round-trip
Parsing and then serializing an unmodified document SHALL reproduce it byte-for-byte. This includes unknown keys, comments, blank lines, trailing whitespace, line endings (LF or CRLF), and a missing final newline.

#### Scenario: Round-trip preserves bytes
- **GIVEN** any document from the conformance corpus, including CRLF and no-final-newline cases
- **WHEN** it is parsed and serialized without mutation
- **THEN** the output equals the input byte-for-byte

### Requirement: Minimal-diff mutations
Mutations (set field, remove field, append log entry, toggle acceptance item, add task) SHALL change only the lines they semantically affect. All other lines SHALL be preserved byte-for-byte.

#### Scenario: Status change touches one line
- **GIVEN** a board with 20 tasks
- **WHEN** task T-007's status is changed from ready to doing
- **THEN** the line diff between before and after contains exactly one changed line

#### Scenario: Append log entry
- **GIVEN** a task without a Log section
- **WHEN** a log entry is appended
- **THEN** a `Log:` line and the entry are added at the end of that task, and no other task's lines change

#### Scenario: Add task
- **GIVEN** a board whose highest numeric task id with prefix T is T-012
- **WHEN** a task is added without an explicit id
- **THEN** it receives id T-013 and is appended at the end of the document

### Requirement: Canonical JSON model
The parsed board SHALL be exposed as a JSON-serializable model. A published JSON Schema (`schema/board.schema.json`) SHALL describe it: board metadata, columns, agents, tasks (with fields, acceptance, log, and source line ranges), and diagnostics. Derived states SHALL be included when computed for a given `now`.

#### Scenario: Model validates against schema
- **GIVEN** any document from the conformance corpus
- **WHEN** it is parsed to the JSON model with derived states
- **THEN** the model validates against `schema/board.schema.json`

### Requirement: Agent registry mutations
The core SHALL provide mutations that add or update an agent entry `{ model?, role?, name? }` and that remove an agent entry. Only lines belonging to the `agents` map in the frontmatter SHALL change; every other line SHALL stay byte-identical. Agent ids SHALL be validated against `[a-z0-9][a-z0-9_-]*` before writing.

#### Scenario: Add agent to block-style registry
- **GIVEN** a board whose frontmatter has a block-style `agents` map with entry `backend-1`
- **WHEN** agent `qa-1` with model `haiku` is added
- **THEN** exactly one line is inserted inside the `agents` map, and every line outside it is unchanged

#### Scenario: Add agent when no registry exists
- **GIVEN** a board whose frontmatter has no `agents` key
- **WHEN** agent `qa-1` is added
- **THEN** an `agents` map containing `qa-1` is added before the closing `---`, and the task body lines are unchanged

#### Scenario: Remove agent
- **GIVEN** a registry with agents `a` and `b`
- **WHEN** agent `b` is removed
- **THEN** the registry contains only `a`, and lines outside the `agents` map are unchanged

#### Scenario: Invalid agent id rejected by mutation
- **WHEN** agent `Bad Id` is added
- **THEN** the mutation fails with error code `invalid-agent-id` and the board is unchanged

### Requirement: Transition log vocabulary
These Log messages SHALL denote state transitions: `added by <agent>`, `claimed`, `claimed (reclaimed from <agent>)`, `sent to review`, `done`, `moved to <column-id>`, and `released`. Matching SHALL be exact and case-sensitive. Any other Log message is narration and SHALL NOT change reconstructed state.

#### Scenario: Narration ignored
- **GIVEN** a task whose Log contains `heartbeat` and `red: tests fail` and no transition messages
- **WHEN** its history is reconstructed
- **THEN** it has no transition events

#### Scenario: Moved to column
- **GIVEN** a task Log line `- 2026-11-30T21:10:00Z a: moved to qa`
- **WHEN** its history is reconstructed
- **THEN** it has one event of kind `move` with column `qa` at 2026-11-30T21:10:00Z by agent `a`

### Requirement: Task history reconstruction
The core SHALL derive a board's history as events `{ timestamp, taskId, agent, kind, column? }`, with kind one of added, claimed, review, done, move or released. Events SHALL be ordered by timestamp; equal timestamps SHALL be ordered so a task's events come after those of the tasks it depends on, then by Log line order, then by task file order. A task with no transition events SHALL be reported as having unknown history.

#### Scenario: History from transition log
- **GIVEN** T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`
- **WHEN** the board history is reconstructed
- **THEN** the events are claimed at 2026-11-30T21:00:00Z by `a`, then done at 2026-11-30T22:00:00Z by `a`

#### Scenario: Events ordered across tasks
- **GIVEN** T-002 claimed at 2026-11-30T20:00:00Z and T-001 claimed at 2026-11-30T21:00:00Z
- **WHEN** the board history is reconstructed
- **THEN** the T-002 event comes before the T-001 event

#### Scenario: Equal timestamps follow dependencies
- **GIVEN** T-002 listed before T-001 in the file, T-002 depending on T-001, and both with `done` at 2026-11-30T23:00:00Z
- **WHEN** the board history is reconstructed
- **THEN** the T-001 event comes before the T-002 event

#### Scenario: Task without history
- **GIVEN** T-003 in a done-kind column with no Log section
- **WHEN** the board history is reconstructed
- **THEN** T-003 is reported as having unknown history

### Requirement: Agent token count
An agent registry entry MAY include `tokens`, a non-negative integer count of tokens that agent has spent. Registry edits SHALL write it after `model`, `role`, and `name`, and SHALL preserve it when other fields of the entry are updated.

#### Scenario: Token count parsed
- **GIVEN** `agents: { sonnet-1: { model: sonnet, tokens: 1834221 } }`
- **WHEN** the board is parsed
- **THEN** agent `sonnet-1` has tokens 1834221

#### Scenario: Token count kept on update
- **GIVEN** `agents: { sonnet-1: { model: sonnet, tokens: 500 } }`
- **WHEN** agent `sonnet-1` is updated with role `implementation`
- **THEN** its entry is `sonnet-1: { model: sonnet, role: implementation, tokens: 500 }`

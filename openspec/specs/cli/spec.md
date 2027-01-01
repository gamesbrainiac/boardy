# cli Specification

## Purpose

Defines the `boardy` command-line interface that agents and humans use to inspect and mutate `.board.md` boards: board discovery, agent identity, commands, JSON output, and exit codes.

## Requirements

### Requirement: Board discovery
Every command SHALL resolve the board file in this order: the `--file <path>` option; then the `BOARDY_FILE` environment variable; then the single `*.board.md` file in the current directory. If no board, or more than one board, is found, the command SHALL exit with code 2 and list the candidates.

#### Scenario: Single board in cwd
- **GIVEN** the current directory contains exactly one file `plan.board.md`
- **WHEN** `boardy list` runs without `--file`
- **THEN** it operates on `plan.board.md`

#### Scenario: Explicit file overrides environment
- **GIVEN** `BOARDY_FILE=a.board.md` and both `a.board.md` and `b.board.md` exist
- **WHEN** `boardy list --file b.board.md` runs
- **THEN** it operates on `b.board.md`

#### Scenario: Ambiguous board
- **GIVEN** the current directory contains `a.board.md` and `b.board.md` and `BOARDY_FILE` is unset
- **WHEN** `boardy list` runs
- **THEN** it exits with code 2 and lists both files as candidates

### Requirement: Agent identity
Mutating commands (`next --claim`, `claim`, `heartbeat`, `move`, `release`, `done`, `log`, `add`, `check`) SHALL require an agent id from `--agent` or `BOARDY_AGENT`, with `--agent` taking precedence. Agent ids SHALL match `[a-z0-9][a-z0-9_-]*`.

#### Scenario: Missing agent identity
- **GIVEN** `BOARDY_AGENT` is unset
- **WHEN** `boardy claim T-001` runs without `--agent`
- **THEN** it exits with code 2 and explains how to set the agent id

#### Scenario: Agent from environment
- **GIVEN** `BOARDY_AGENT=backend-1`
- **WHEN** `boardy claim T-001` runs
- **THEN** T-001 is claimed by `backend-1`

### Requirement: Exit codes
The CLI SHALL exit with 0 on success, 1 on board validation errors, 2 on usage errors, 3 on conflicts (claimed by another agent, not the owner, blocked task, WIP limit), 4 on lock timeout, and 5 when a task or column is not found.

#### Scenario: Unknown task id
- **WHEN** `boardy show T-999` runs on a board without T-999
- **THEN** it exits with code 5

#### Scenario: Invalid option
- **WHEN** `boardy list --state sleeping` runs
- **THEN** it exits with code 2 and lists the valid states

### Requirement: JSON output
Every command SHALL accept `--json`. With `--json`, stdout SHALL contain exactly one JSON document of shape `{ ok, command, data?, error?: { code, message }, diagnostics? }`, and human-oriented text SHALL NOT be written to stdout. The schema SHALL be published at `schema/cli-output.schema.json`.

#### Scenario: JSON success output
- **WHEN** `boardy show T-001 --json` runs
- **THEN** stdout parses as JSON with `ok: true` and `data.task.id` equal to "T-001"
- **AND** the document validates against `schema/cli-output.schema.json`

#### Scenario: JSON error output
- **GIVEN** T-001 is claimed by agent `a` with a valid lease
- **WHEN** `boardy claim T-001 --agent b --json` runs
- **THEN** it exits with code 3 and stdout has `ok: false` and `error.code` "conflict"

### Requirement: Mutation bookkeeping
Every successful mutating command SHALL append a Log entry `- <now UTC> <agent>: <message>` to each affected task and set its `updated` field to now.

#### Scenario: Move is logged
- **WHEN** agent `backend-1` runs `boardy move T-001 review`
- **THEN** T-001 has `updated` set to now and a new Log entry by `backend-1` mentioning the move to review

### Requirement: Init command
`boardy init [path] [--title <t>]` SHALL create a new board with `boardy: 1`, the title, and the default columns. It SHALL refuse to overwrite an existing file (exit 2). Without a path it SHALL create `<slug-of-title>.board.md`, or `board.board.md` when no title is given.

#### Scenario: Init new board
- **WHEN** `boardy init plan.board.md --title Plan` runs in an empty directory
- **THEN** `plan.board.md` exists and `boardy validate` on it reports zero diagnostics

#### Scenario: Init refuses overwrite
- **GIVEN** `plan.board.md` exists
- **WHEN** `boardy init plan.board.md` runs
- **THEN** it exits with code 2 and the file is unchanged

### Requirement: Validate command
`boardy validate` SHALL print all diagnostics with line numbers. It SHALL exit 1 when any error-severity diagnostic exists and 0 otherwise, including when only warnings exist.

#### Scenario: Validate reports errors
- **GIVEN** a board where T-002 depends on nonexistent T-099
- **WHEN** `boardy validate` runs
- **THEN** it prints BD031 with its line number and exits with code 1

#### Scenario: Warnings only
- **GIVEN** a board whose only diagnostic is BD112
- **WHEN** `boardy validate` runs
- **THEN** it prints the warning and exits with code 0

### Requirement: List and show commands
`boardy list` SHALL list tasks in file order with id, title, status, agent, and derived state. It SHALL support filters `--state <derived-state>`, `--agent <id>`, and `--group <g>`, combined with AND. `boardy show <id>` SHALL print the task's fields, derived state, acceptance progress, and log.

#### Scenario: Filter by derived state
- **GIVEN** a board with tasks in ready, blocked, and claimed derived states
- **WHEN** `boardy list --state ready` runs
- **THEN** only tasks with derived state ready are listed

#### Scenario: Combined filters
- **WHEN** `boardy list --agent backend-1 --group auth` runs
- **THEN** only tasks with agent backend-1 and group auth are listed

### Requirement: Next command
`boardy next` SHALL select the best `ready` task: highest priority (urgent > high > medium > low > unset), ties broken by file order. `--group` restricts candidates, and `--reclaim` also considers `stale` tasks. With `--claim` it SHALL claim the selected task atomically. If there is no candidate it SHALL exit 0 with an empty result.

#### Scenario: Highest priority wins
- **GIVEN** ready tasks T-001 (medium) and T-002 (high)
- **WHEN** `boardy next` runs
- **THEN** T-002 is selected

#### Scenario: File order breaks ties
- **GIVEN** ready tasks T-005 and T-003, both high priority, with T-005 appearing first in the file
- **WHEN** `boardy next` runs
- **THEN** T-005 is selected

#### Scenario: Nothing ready
- **GIVEN** every remaining task is blocked or claimed
- **WHEN** `boardy next --json` runs
- **THEN** it exits 0 and `data.task` is null

#### Scenario: Reclaim stale task
- **GIVEN** no ready tasks and T-004 with a lease that expired 10 minutes ago
- **WHEN** `boardy next --reclaim --claim --agent b` runs
- **THEN** T-004 is claimed by `b` and its log records the takeover from the previous agent

### Requirement: Claim command
`boardy claim <id>` SHALL move the task to the first `active`-kind column, set `agent` and `lease` (now plus the board lease duration), and log "claimed". It SHALL fail with exit 3 if another agent holds a non-stale claim, if the task is blocked, or if the move would exceed the WIP limit. Re-claiming one's own task SHALL refresh the lease.

#### Scenario: Claim ready task
- **GIVEN** board lease `30m` and ready task T-001
- **WHEN** `boardy claim T-001 --agent a` runs at 2026-11-30T21:00:00Z
- **THEN** T-001 has status equal to the first active column, agent `a`, and lease 2026-11-30T21:30:00Z

#### Scenario: Claim blocked task rejected
- **GIVEN** T-002 depends on unfinished T-001
- **WHEN** `boardy claim T-002 --agent a` runs
- **THEN** it exits with code 3 naming T-001 as the blocker

### Requirement: Heartbeat command
`boardy heartbeat <id>` SHALL extend the lease to now plus the board lease duration. Only the owning agent may heartbeat; any other agent SHALL get exit 3.

#### Scenario: Heartbeat extends lease
- **GIVEN** T-001 is claimed by `a` with a lease expiring in 5 minutes and board lease `30m`
- **WHEN** `boardy heartbeat T-001 --agent a` runs
- **THEN** the lease becomes now plus 30 minutes

#### Scenario: Heartbeat by non-owner
- **GIVEN** T-001 is claimed by `a`
- **WHEN** `boardy heartbeat T-001 --agent b` runs
- **THEN** it exits with code 3 and the lease is unchanged

### Requirement: Move command
`boardy move <id> <column-id>` SHALL set the task's status to that column. It SHALL be allowed only for the owning agent or for an unclaimed task. It SHALL fail with exit 3 if the target column would exceed its WIP limit, unless `--force` is given. An unknown column SHALL exit 5.

#### Scenario: WIP limit enforced
- **GIVEN** column doing with wip 2 already holding two tasks
- **WHEN** `boardy move T-009 doing --agent a` runs
- **THEN** it exits with code 3 and T-009 is unchanged

#### Scenario: Force past WIP limit
- **GIVEN** column doing with wip 2 already holding two tasks
- **WHEN** `boardy move T-009 doing --agent a --force` runs
- **THEN** T-009 is moved and the log entry notes the forced WIP override

### Requirement: Release command
`boardy release <id>` SHALL clear `agent` and `lease` and move the task to the first `ready`-kind column, or to the first `backlog`-kind column if there is none. Only the owner, or any agent when the claim is stale, may release.

#### Scenario: Release own task
- **GIVEN** T-001 is claimed by `a`
- **WHEN** `boardy release T-001 --agent a` runs
- **THEN** T-001 has no agent or lease and is in the first ready-kind column

### Requirement: Done command
`boardy done <id>` SHALL move the task to the first `done`-kind column, or with `--review` to the first `review`-kind column. It SHALL clear the `lease`, keep `agent` for attribution, and require ownership or an unclaimed task.

#### Scenario: Complete task
- **GIVEN** T-001 is claimed by `a`
- **WHEN** `boardy done T-001 --agent a` runs
- **THEN** T-001 is in the first done-kind column with agent `a` and no lease

#### Scenario: Send to review
- **WHEN** `boardy done T-001 --review --agent a` runs
- **THEN** T-001 is in the first review-kind column and keeps its agent

### Requirement: Acceptance gate on completion
`boardy done <id>` without `--review` SHALL refuse with exit code 3 when the task has unticked Acceptance items, listing them. `--force` SHALL override the gate and record the override, with the unticked items, in the task Log. `--review` SHALL NOT be gated.

#### Scenario: Unticked acceptance blocks done
- **GIVEN** T-001 is claimed by `a` and has 1 of 3 acceptance items ticked
- **WHEN** `boardy done T-001 --agent a` runs
- **THEN** the command exits 3, lists the 2 unticked items, and the board is unchanged

#### Scenario: Force past acceptance gate
- **GIVEN** T-001 is claimed by `a` and has unticked acceptance items
- **WHEN** `boardy done T-001 --force --agent a` runs
- **THEN** T-001 is in the first done-kind column
- **AND** its Log records a forced completion naming the unticked items

#### Scenario: Review is not gated
- **GIVEN** T-001 is claimed by `a` and has unticked acceptance items
- **WHEN** `boardy done T-001 --review --agent a` runs
- **THEN** T-001 is in the first review-kind column

### Requirement: Log command
`boardy log <id> "<message>"` SHALL append a log entry by the calling agent. Messages SHALL be single-line; embedded newlines SHALL be replaced by spaces.

#### Scenario: Append message
- **WHEN** `boardy log T-001 "tests green" --agent a` runs
- **THEN** T-001's last log entry is by `a` with message "tests green"

### Requirement: Add command
`boardy add "<title>"` SHALL append a new task with a generated id, status defaulting to the first `backlog`-kind column, and optional `--depends`, `--group`, `--priority`, `--status`, and `--prefix`. The generated id SHALL use `--prefix` when given, otherwise the board's `id_prefix`. It SHALL print the new id. Unknown dependencies or statuses, and prefixes not matching `[A-Za-z][A-Za-z0-9]*`, SHALL be rejected before writing.

#### Scenario: Add task with dependency
- **GIVEN** a board whose highest task id is T-012
- **WHEN** `boardy add "Write docs" --depends T-003 --agent a` runs
- **THEN** it prints T-013 and T-013 exists with depends T-003 and status backlog

#### Scenario: Add with unknown dependency rejected
- **WHEN** `boardy add "X" --depends T-404 --agent a` runs
- **THEN** it exits with code 1 reporting BD031 and the file is unchanged

#### Scenario: Add with explicit prefix
- **GIVEN** a board whose `id_prefix` is `T` and which already has tasks OPS-1 and OPS-2
- **WHEN** `boardy add "Deflake watcher" --prefix OPS --agent a` runs
- **THEN** it prints OPS-3

#### Scenario: Add uses board id_prefix
- **GIVEN** a board with `id_prefix: OPS` and no OPS tasks
- **WHEN** `boardy add "Triage" --agent a` runs
- **THEN** it prints OPS-1

#### Scenario: Invalid prefix rejected
- **WHEN** `boardy add "X" --prefix 9x --agent a` runs
- **THEN** it exits 2 and the file is unchanged

### Requirement: Check command
`boardy check <id> <n>` SHALL toggle the n-th (1-based) acceptance item of the task. An out-of-range `n` SHALL exit 5.

#### Scenario: Tick acceptance item
- **GIVEN** T-001 has 3 unchecked acceptance items
- **WHEN** `boardy check T-001 2 --agent a` runs
- **THEN** only item 2 becomes checked and acceptance progress is 1 of 3

### Requirement: Agent command
`boardy agent add <id> [--model] [--role] [--name]`, `boardy agent remove <id>` and `boardy agent list` SHALL manage the board's agent registry. Mutating subcommands SHALL use the standard transaction, append a log entry only when a task is affected, and exit 2 for an invalid id. Removing an agent that tasks still reference SHALL exit 3 unless `--force` is given.

#### Scenario: Register an ad-hoc agent
- **GIVEN** a board whose registry contains `sonnet-1`, and task T-001 with `agent: orchestrator`
- **WHEN** `boardy agent add orchestrator --role orchestrator --agent orchestrator` runs
- **THEN** it exits 0 and `boardy validate` no longer reports `BD110` for T-001

#### Scenario: Remove referenced agent refused
- **GIVEN** task T-001 claimed by `sonnet-1`
- **WHEN** `boardy agent remove sonnet-1 --agent orchestrator` runs
- **THEN** it exits 3 naming T-001, and the file is unchanged

#### Scenario: List agents as JSON
- **GIVEN** a registry with `haiku-1` (model `haiku`) and `opus-1` (model `opus`)
- **WHEN** `boardy agent list --json` runs
- **THEN** the JSON field `data.agents` lists `haiku-1` and `opus-1` with their models

### Requirement: Agent usage command
`boardy agent usage <id> <tokens>` SHALL add `<tokens>` to the agent's recorded count, treating a missing count as 0. With `--set`, it SHALL replace the count. The command SHALL use the standard transaction, print the new total, exit 5 for an unregistered agent, and exit 2 for a value that is not a non-negative integer.

#### Scenario: Usage accumulates
- **GIVEN** agent `sonnet-1` registered with tokens 1000
- **WHEN** `boardy agent usage sonnet-1 250 --agent orchestrator` runs
- **THEN** it prints 1250 and `sonnet-1` has tokens 1250

#### Scenario: Usage set replaces
- **GIVEN** agent `sonnet-1` registered with tokens 1000
- **WHEN** `boardy agent usage sonnet-1 40 --set --agent orchestrator` runs
- **THEN** `sonnet-1` has tokens 40

#### Scenario: Usage for unknown agent
- **WHEN** `boardy agent usage ghost-1 10 --agent orchestrator` runs
- **THEN** it exits 5 and the file is unchanged

#### Scenario: Invalid usage value
- **WHEN** `boardy agent usage sonnet-1 -3 --agent orchestrator` runs
- **THEN** it exits 2 and the file is unchanged

### Requirement: Skill install command
`boardy skill install [--dir <path>] [--force]` SHALL write the agent skill bundled with the CLI to `<dir>/boardy/SKILL.md`, creating missing directories. `<dir>` SHALL default to `.claude/skills` in the current directory. The command SHALL NOT need a board or an agent id. When the target file exists with different content it SHALL exit 2 and leave the file unchanged, unless `--force` is given.

#### Scenario: Install the skill
- **WHEN** `boardy skill install` runs in a directory without a board
- **THEN** it exits with code 0
- **AND** the file `.claude/skills/boardy/SKILL.md` contains `name: boardy`

#### Scenario: Install the skill into another directory
- **WHEN** `boardy skill install --dir .agents/skills` runs
- **THEN** it exits with code 0
- **AND** the file `.agents/skills/boardy/SKILL.md` contains `name: boardy`

#### Scenario: Reinstalling an unchanged skill
- **GIVEN** `boardy skill install` has run
- **WHEN** `boardy skill install --json` runs
- **THEN** it exits with code 0 and the JSON field `data.status` is `unchanged`

#### Scenario: Skill install refuses to overwrite local edits
- **GIVEN** the file `.claude/skills/boardy/SKILL.md` contains `my own notes`
- **WHEN** `boardy skill install` runs
- **THEN** it exits with code 2 and stderr mentions `--force`
- **AND** the file still contains `my own notes`

#### Scenario: Skill install with force
- **GIVEN** the file `.claude/skills/boardy/SKILL.md` contains `my own notes`
- **WHEN** `boardy skill install --force` runs
- **THEN** it exits with code 0
- **AND** the file contains `name: boardy` and no longer contains `my own notes`

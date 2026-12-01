# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

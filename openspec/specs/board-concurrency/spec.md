# board-concurrency Specification

## Purpose

Guarantees that multiple processes, typically parallel AI subagents, can mutate the same `.board.md` file without lost updates, double claims, torn writes, or corruption.

## Requirements

### Requirement: Exclusive board lock
Every mutating command SHALL hold an exclusive lock on the board while it reads, mutates, and writes. The lock SHALL be a sibling file `<board>.lock`, created exclusively and containing `{ pid, host, agent, acquiredAt }`. It SHALL be removed after the write, including on error.

#### Scenario: Lock released after mutation
- **WHEN** `boardy claim T-001 --agent a` completes, successfully or not
- **THEN** no `<board>.lock` file remains

### Requirement: Lock acquisition timeout
A command that cannot acquire the lock SHALL retry with jittered backoff until `BOARDY_LOCK_TIMEOUT` milliseconds have elapsed (default 5000). It SHALL then exit with code 4 without modifying the board.

#### Scenario: Lock timeout
- **GIVEN** a fresh lock file held by another live process
- **WHEN** `boardy log T-001 "x" --agent a` runs with `BOARDY_LOCK_TIMEOUT=200`
- **THEN** it exits with code 4 within about 200 ms plus backoff and the board is unchanged

### Requirement: Stale lock breaking
A lock whose `acquiredAt` is older than 30 seconds SHALL be considered abandoned. The next acquirer SHALL replace it and emit a warning to stderr that names the previous holder.

#### Scenario: Abandoned lock is broken
- **GIVEN** a lock file with `acquiredAt` 60 seconds ago
- **WHEN** `boardy log T-001 "x" --agent a` runs
- **THEN** the command succeeds and stderr warns that the lock held by the previous agent was broken

### Requirement: Read under lock
Mutating commands SHALL read and parse the board only after acquiring the lock. All precondition checks (ownership, blocked, WIP, staleness) SHALL be evaluated against that fresh read.

#### Scenario: Concurrent claimers get distinct tasks
- **GIVEN** a board with 10 ready tasks
- **WHEN** 8 processes concurrently run `boardy next --claim` with distinct agent ids
- **THEN** all 8 exit 0, each claims a different task, and the board shows exactly 8 claimed tasks with one "claimed" log entry each

#### Scenario: Concurrent claim of same task
- **GIVEN** ready task T-001
- **WHEN** agents `a` and `b` concurrently run `boardy claim T-001`
- **THEN** exactly one succeeds and the other exits with code 3

### Requirement: Atomic writes
The board SHALL be written by writing a temporary file in the same directory and renaming it over the original. Readers SHALL never observe a partially written board.

#### Scenario: Readers never see torn writes
- **GIVEN** one process repeatedly mutating the board and another repeatedly parsing it
- **WHEN** both run for 200 iterations
- **THEN** every parse by the reader yields BD001-free, error-free boards

### Requirement: No new errors written
A mutation SHALL NOT be written if the resulting board has error-severity diagnostics that the board did not have before. In that case the command SHALL exit 1 and report the new diagnostics.

#### Scenario: Mutation introducing an error is refused
- **WHEN** `boardy add "X" --priority p1 --agent a` runs
- **THEN** the file is unchanged and the command exits with code 1 reporting BD041

#### Scenario: Pre-existing errors do not block unrelated mutations
- **GIVEN** a board where T-005 has BD041 invalid priority
- **WHEN** `boardy log T-001 "progress" --agent a` runs
- **THEN** the log entry is written and exit code is 0

### Requirement: Lease-based claim ownership
A claim SHALL be considered held while its lease is in the future. Another agent SHALL NOT be able to claim, move, or complete a task whose claim is held. Once the lease has expired, `claim` and `next --reclaim` SHALL allow takeover, logging "reclaimed from <previous agent>".

#### Scenario: Claim of held task rejected
- **GIVEN** T-001 is claimed by `a` with a lease 10 minutes in the future
- **WHEN** `boardy claim T-001 --agent b` runs
- **THEN** it exits with code 3 naming `a` and the lease expiry

#### Scenario: Takeover of stale claim
- **GIVEN** T-001 is claimed by `a` with a lease that expired 5 minutes ago
- **WHEN** `boardy claim T-001 --agent b` runs
- **THEN** T-001 is claimed by `b` and the log records "reclaimed from a"

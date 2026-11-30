# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`. Cross-change deps use `<change>#N.M`.

## 1. Package scaffold and harness

- [x] 1.1 [model:haiku] [after:add-board-format#1.1] Scaffold `packages/cli` (`@boardy/cli`, bin `boardy`, commander, tsup single-file ESM bundle with shebang, vitest config with 90/85 thresholds) and `features/step_definitions/cli/` plus `board-concurrency/`; verify: `pnpm --filter @boardy/cli build` produces `dist/boardy.js` and `node dist/boardy.js --help` exits 0
- [x] 1.2 [model:sonnet] [after:1.1,add-board-format#1.2] Gherkin CLI harness: temp-dir world, `Given a board file "<name>":` docstring, `Given the environment variable`, `When I run "boardy …"` (spawns the built CLI with `BOARDY_NOW`), and steps asserting exit code, stdout/stderr, JSON path, and resulting file/task fields; verify: `pnpm gherkin --dry-run --tags "@cli or @board-concurrency"` reports no undefined harness steps
- [x] 1.3 [model:sonnet] [after:1.1] Reporter layer (text and JSON), error-to-exit-code mapping, `schema/cli-output.schema.json`, board discovery, and agent identity resolution. Gherkin first: "Single board in cwd", "Explicit file overrides environment", "Ambiguous board", "Missing agent identity", "Agent from environment", "Invalid option"; verify: scenarios pass

## 2. Concurrency core

- [x] 2.1 [model:opus] [after:1.1] Implement the lockfile (O_EXCL create, JSON metadata, jittered backoff, `BOARDY_LOCK_TIMEOUT`, stale breaking via rename-tombstone, release in finally/exit) and the atomic temp-file+rename writer with Windows EPERM retry. Unit tests first for backoff, stale breaking, release on throw, and tombstone race; verify: unit tests pass
- [x] 2.2 [model:opus] [after:2.1,1.2,add-board-format#3.4] Implement `withBoardTransaction` (lock → fresh read → baseline diagnostics → command → validate → new-error comparison → atomic write → release) and the `log` command as the first consumer. Gherkin first: "Lock released after mutation", "Lock timeout", "Abandoned lock is broken", "Mutation introducing an error is refused", "Pre-existing errors do not block unrelated mutations", "Append message", "Move is logged"; verify: scenarios pass

## 3. Read-only commands

- [x] 3.1 [model:sonnet] [after:1.3,add-board-format#3.4] `init` and `validate`. Gherkin first: "Init new board", plus discovery/usage scenarios deferred from 1.3 ("Single board in cwd", "Explicit file overrides environment", "Ambiguous board", "Invalid option"), "Init refuses overwrite", "Validate reports errors", "Warnings only"; verify: scenarios pass
- [x] 3.2 [model:sonnet] [after:1.3,add-board-format#3.3] `list` (filters ANDed) and `show`. Gherkin first: "Filter by derived state", "Combined filters", "Unknown task id", "JSON success output"; verify: scenarios pass

## 4. Mutating commands

- [x] 4.1 [model:sonnet] [after:2.2,add-board-format#4.2] `claim` and `heartbeat` with lease and ownership rules. Gherkin first: "Claim ready task", plus identity scenarios deferred from 1.3 ("Missing agent identity", "Agent from environment"), "Claim blocked task rejected", "Heartbeat extends lease", "Heartbeat by non-owner", "Claim of held task rejected", "Takeover of stale claim", "JSON error output"; verify: scenarios pass
- [x] 4.2 [model:sonnet] [after:4.1] `next` (priority/file-order selection, `--group`, `--reclaim`, `--claim`). Gherkin first: "Highest priority wins", "File order breaks ties", "Nothing ready", "Reclaim stale task", plus unit tests for ordering; verify: scenarios pass
- [x] 4.3 [model:sonnet] [after:4.1] `move` (WIP enforcement and `--force`), `release`, and `done` (`--review`). Gherkin first: "WIP limit enforced", "Force past WIP limit", "Release own task", "Complete task", "Unticked acceptance blocks done", "Force past acceptance gate", "Review is not gated", "Send to review". Also switch the "Move is logged" scenario steps from the in-process transaction stand-in (added in 2.2) to the real `boardy move` command; verify: scenarios pass
- [x] 4.4 [model:sonnet] [after:2.2,add-board-format#4.2] `add` (ID generation, option validation, pre-write rejection) and `check`. Gherkin first: "Add task with dependency", "Add with unknown dependency rejected", "Tick acceptance item". Also switch the "Mutation introducing an error is refused" scenario steps from the in-process transaction stand-in (added in 2.2) to the real `boardy add --priority p1` command; verify: scenarios pass
- [x] 4.5 [model:opus] [after:4.2,4.3] Concurrency stress acceptance. Gherkin first: "Concurrent claimers get distinct tasks" (8 real processes), "Concurrent claim of same task", "Readers never see torn writes"; fix any races found; verify: scenarios pass 20 consecutive runs (`pnpm gherkin --tags @board-concurrency` in a loop)
- [ ] 4.6 [model:haiku] [after:4.4,4.5] Write `docs/cli.md` (every command, options, exit codes, JSON shape, env vars) and add a cold-start benchmark (`list` on the 500-task corpus board); verify: the documented examples run as written in a doc test and the benchmark is under 150ms

## 5. Dogfooding

- [x] 5.1 [model:sonnet] [after:4.4] Implement `tools/openspec-board-sync` (`pnpm board:sync`): parse active changes' `tasks.md` lines, stable ids via `x-prefixes`, depends from `[after:]`, `x-model`, `x-openspec`, group = change; idempotent add-only; two-way done/tick convergence; writes via `withBoardTransaction`. Unit tests first for the line parser and id mapping, plus an idempotency test (sync twice gives no diff); verify: tests pass and `pnpm board:sync` generates a `boardy.board.md` that `boardy validate` accepts with zero errors
- [ ] 5.2 [model:haiku] [after:5.1] Write `docs/agents.md`: the agent loop (`boardy next --claim` → work → `heartbeat` while working → `log` → `check` → `done`/`--review`; `release` on abort), env setup (`BOARDY_AGENT`, `BOARDY_FILE`), exit-code handling, and a copy-paste prompt snippet for subagents; verify: each command in the guide runs successfully against `examples/` boards in a doc test

## Workflow follow-up

- Run `pnpm trace --strict --change add-cli`, then archive the change.
- After 5.1 lands, the orchestrator switches task scheduling from `tasks.md` to `boardy.board.md`.

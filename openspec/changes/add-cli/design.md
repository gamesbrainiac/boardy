# Design

## Context

`@boardy/core` provides pure `parse`, `serialize`, `derive`, `validate`, and mutation functions (see `add-board-format`). The CLI adds I/O, identity, locking, and command semantics on top. Its primary users are AI subagents running in parallel shells on the same machine. Humans are secondary. See proposal.md.

## Goals / Non-Goals

**Goals:**
- No lost updates or double claims with N concurrent local processes.
- Deterministic, machine-readable output (`--json`) and exit codes that agents can branch on.
- Fast cold start (under 150ms for `list` on a 500-task board), since agents call it often.

**Non-Goals:**
- Network filesystem or cross-host lock correctness (best effort; documented).
- Interactive prompts. The CLI never prompts, because agents can't answer.

## Decisions

- **commander for argument parsing; tsup bundles to one ESM file** (`dist/boardy.js` with a `#!/usr/bin/env node` shebang). This minimizes cold start and install surface. *Alternative:* yargs is heavier, and oclif is far heavier.
- **Command pipeline.** Every mutating command is a pure function `(board, args, ctx{agent, now}) → { board', result } | Conflict`. A shared `withBoardTransaction` runs: acquire lock → read → parse → baseline diagnostics → run command → validate → compare error sets → atomic write → release. Commands stay testable without touching the filesystem.
- **Lock implementation.** `fs.open(lockPath, 'wx')` creates the lock exclusively, then writes JSON `{pid, host, agent, acquiredAt}`. Retries use exponential backoff from 10ms, with ±50% jitter and a 250ms cap, until `BOARDY_LOCK_TIMEOUT` (default 5000ms). A lock older than 30s is broken with `rename` to a unique tombstone and then `unlink`, so two breakers can't both win. Release happens in `finally`, plus `process.on('exit')`.
- **Atomic write.** Write `.<name>.<pid>.<rand>.tmp` in the same directory, `fsync`, then `rename` over the board. On Windows, `rename` replaces the file atomically via `fs.rename`, with retry on EPERM/EBUSY (antivirus).
- **"No new errors" rule.** It compares error diagnostics keyed by (code, task id or line content) between the baseline and the result. Pre-existing errors never block unrelated mutations.
- **Time and identity injection.** `BOARDY_NOW` (an ISO timestamp, test-only) overrides the clock. `--agent` overrides `BOARDY_AGENT`. This makes Gherkin scenarios deterministic.
- **Output.** A `Reporter` interface has `TextReporter` (stdout/stderr, colours only when the output is a TTY and `NO_COLOR` is unset) and `JsonReporter` (exactly one JSON document on stdout). The `schema/cli-output.schema.json` contract is checked by tests.
- **Column resolution.** "First column of kind X" means the first in frontmatter order. When no such column exists, commands exit 5 with a clear message.
- **Dogfood sync (`tools/openspec-board-sync`).** This is repo tooling, not part of `@boardy/cli`. It parses every active change's `tasks.md` using the task line format from config. Each task id gets a stable board id: `<PREFIX>-<N*100+M>`, where PREFIX is an uppercase abbreviation per change, stored in `x-prefixes` in the board frontmatter so it's stable once assigned. Fields: `group: <change>`, `depends` translated from `[after:]` (including cross-change `change#N.M`), `x-model` from `[model:]`, and `x-openspec: <change>#N.M`. It's idempotent: it adds missing tasks, never deletes, and never overwrites runtime fields (status, agent, lease, log). Ticking is two-way convergent: a board task in a done-kind column ticks the `tasks.md` checkbox, and a ticked checkbox moves the board task to done. Writes go through the CLI's transaction code, so they're lock-safe.
- **Test layers.** Gherkin acceptance scenarios spawn the built `dist/boardy.js` against temp boards (with `BOARDY_NOW` set). Concurrency scenarios spawn real parallel processes. Vitest unit tests cover the lock (backoff, stale breaking, release on error), next-selection ordering, and the sync tool's line parser.

## Risks / Trade-offs

- [Flaky concurrency tests] → Assert invariants (distinct claims, log counts) rather than timing, and use a generous lock timeout in tests.
- [Clock skew between processes breaking stale-lock detection] → Same machine only in the MVP. 30s is far above typical skew.
- [Agents bypass the CLI and edit by hand during a locked write] → The rename means a hand edit is either fully overwritten or survives. `docs/agents.md` tells agents to always use the CLI for state changes.
- [Lockfile left behind by SIGKILL] → Broken automatically after 30s.

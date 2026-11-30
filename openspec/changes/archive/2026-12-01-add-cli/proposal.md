# Proposal

## Why

Agents can edit `.board.md` files by hand, but when several subagents work at once, hand edits race. Two agents can claim the same task, and one agent's write can overwrite another's. Agents also need a reliable way to ask "what should I work on next?" without re-implementing the derived-state rules. A `boardy` CLI provides safe, atomic, scriptable board operations with machine-readable output.

## What Changes

- New package `packages/cli` (`@boardy/cli`, binary `boardy`) built on `@boardy/core`.
- Board discovery (`--file`, `BOARDY_FILE`, or the single `*.board.md` in cwd) and agent identity (`--agent`, `BOARDY_AGENT`).
- Commands: `init`, `validate`, `list`, `show`, `next`, `claim`, `heartbeat`, `move`, `release`, `done`, `log`, `add`, `check`.
- `--json` output with a stable schema on every command, plus documented exit codes.
- Concurrency: lockfile with stale-lock breaking, re-read under lock, atomic temp-file + rename writes, and a refusal to write boards that would gain new errors.
- Lease handling: claims set a lease, `heartbeat` extends it, and `next --reclaim` takes over stale claims.
- Dogfooding (repo tooling, not product): `tools/openspec-board-sync` mirrors OpenSpec `tasks.md` files into `boardy.board.md`, and `docs/agents.md` is the agent workflow guide.

## Capabilities

### New Capabilities

- `cli`: The `boardy` command surface: discovery, identity, commands, output formats, and exit codes.
- `board-concurrency`: Safe concurrent mutation of a board file by multiple processes: locking, atomic writes, claim conflicts, and leases.

### Modified Capabilities

None.

## Impact

- New package `packages/cli`, depending on `@boardy/core` mutation and derive APIs (`add-board-format` groups 3–4).
- New repo tool `tools/openspec-board-sync` and the generated `boardy.board.md` at the repo root.
- New docs: `docs/cli.md` and `docs/agents.md`.

## Out of scope

- Network or remote boards, and any daemon or server mode (`boardy view` is owned by `add-renderer`).
- Frontmatter editing commands (columns or agents) beyond `init`.
- Cross-machine locking on network filesystems (best effort only).
- Publishing the CLI to npm.

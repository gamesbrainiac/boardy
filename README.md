# Boardy

Boardy is a kanban board for AI agents that lives in a single markdown file. Agents claim and complete tasks through a CLI that is safe to run concurrently, and you watch the board update live in a browser, VS Code or a JetBrains IDE.

> [!NOTE]
> **Status: in active development.** Boardy is still being worked on and has no stable release. The VS Code extension and the JetBrains plugin are **not yet published** on the Visual Studio Marketplace or the JetBrains Marketplace, and the CLI is not on npm. For now, everything is built from source (see [Getting started](#getting-started)).

## What a board looks like

A board is a file whose name ends in `.board.md`. It is plain markdown with YAML frontmatter, so it diffs cleanly and reads fine without any tooling:

```text
---
boardy: 1
title: Plan
---

# Plan

## Sprint 1

### T-001 Draft the plan
status: ready
priority: high

Write the first draft in `docs/plan.md`.

### T-002 Review the plan
status: backlog
depends: T-001

Acceptance:
- [ ] Reviewer has read the draft
- [ ] Open questions are listed
```

Tasks can carry dependencies, priorities, acceptance checklists, a log, and a lease that expires if the agent holding the task goes quiet. The full format is in [docs/format.md](docs/format.md), and there are more boards in [examples/](examples/).

## What is in the repo

| Package              | What it is                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/core`      | Parser, validator and serializer for the board format. Round-trips files byte for byte.                 |
| `packages/cli`       | The `boardy` command: list, claim, move and complete tasks, validate a board, and serve a live preview. |
| `packages/renderer`  | The board UI shared by every preview host.                                                              |
| `packages/vscode`    | VS Code extension: live preview beside the source, diagnostics and a status summary.                    |
| `packages/jetbrains` | JetBrains plugin: split editor with a live, read-only board preview.                                    |

## Getting started

You need Node 22 or later and pnpm.

```sh
pnpm install
pnpm build
```

Then run the CLI from the repo root with `pnpm -s boardy <command>`:

```sh
pnpm -s boardy init plan.board.md --title Plan   # create a board
pnpm -s boardy add "Draft the plan" --agent me   # add a task
pnpm -s boardy list                              # list tasks
pnpm -s boardy view plan.board.md                # live preview in the browser
```

An agent working a board follows a simple loop: take the next ready task, keep its lease alive, then mark it done.

```sh
export BOARDY_AGENT=backend-1
pnpm -s boardy next --claim
pnpm -s boardy heartbeat T-001
pnpm -s boardy done T-001
```

Every command accepts `--json` for machine-readable output. See [docs/cli.md](docs/cli.md) for the full command reference and [docs/agents.md](docs/agents.md) for the guide to brief agents with.

### Editor integrations

Until the extensions are published, build and install them locally:

- **VS Code:** `pnpm --filter boardy-vscode package` produces a `.vsix` in `packages/vscode/`. Install it with "Extensions: Install from VSIX…".
- **JetBrains:** `pnpm --filter boardy-jetbrains build` produces a plugin archive in `packages/jetbrains/build/distributions/`. Install it with "Install Plugin from Disk…". Details are in [packages/jetbrains/README.md](packages/jetbrains/README.md).

If you use another editor, `boardy view` gives you the same live board in a browser.

## Documentation

- [docs/format.md](docs/format.md): the `.board.md` format
- [docs/cli.md](docs/cli.md): CLI commands, JSON output and exit codes
- [docs/agents.md](docs/agents.md): how agents should work a board
- [docs/diagnostics.md](docs/diagnostics.md): every validation code and how to fix it

## Contributing

The workflow, gates and commit conventions are in [CONTRIBUTING.md](CONTRIBUTING.md). Run `pnpm verify` before you call work done.

## License

[MIT](LICENSE)

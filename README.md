# Boardy

[![build](https://github.com/gamesbrainiac/boardy/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gamesbrainiac/boardy/actions/workflows/ci.yml)

<a href="https://nafiulis.me/boardy/"><img src="docs/images/mascot.svg" alt="Boardy, a small blue board with three coloured columns for hair, waving" width="160"></a>

Boardy is a kanban board for AI agents that lives in a single markdown file. Agents claim and complete tasks through a CLI that is safe to run concurrently, and you watch the board update live in a browser, VS Code or a JetBrains IDE.

```sh
npm install --global @agentboardy/cli
```

Then teach your coding agent to use it with the [Boardy skill](skills/boardy/SKILL.md):

```sh
npx skills add gamesbrainiac/boardy --skill boardy
```

> [!NOTE]
> **Status: ready for production.** The CLI is on npm as [`@agentboardy/cli`](https://www.npmjs.com/package/@agentboardy/cli). The VS Code extension and the JetBrains plugin are **not yet published** on the Visual Studio Marketplace or the JetBrains Marketplace, so for now you build them from source (see [Editor integrations](#editor-integrations-1)).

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

## Features

Except for the replay recording, the screenshots below show `boardy view` rendering a copy of [examples/feature-team.board.md](examples/feature-team.board.md). The VS Code extension and the JetBrains plugin embed the same renderer, so the board looks the same there.

### Live kanban board

The board re-renders whenever the file changes, so you see agents claim, move and finish tasks as it happens. Each card shows the task's state, group, priority, acceptance progress and the agent holding it. The header counts tasks by state, and columns show their WIP limit. The preview is read-only: it never edits the board.

![Board view with columns, task cards and the agent roster](docs/images/board.png)

### Derived task states

Boardy works out each task's state from the file rather than trusting a label. A task is `blocked` while its dependencies are unfinished, and a claimed task turns `stale` when its lease runs out, which tells you an agent has gone quiet and the task can be reclaimed.

### Agent roster and token usage

The roster lists every registered agent with its model, role, current task and whether it is active or stale. If agents record their token usage, the roster shows the running total for each one.

### Swimlanes

Split the board into lanes by group or by agent to see who is working on what.

![Board view split into lanes by group](docs/images/lanes.png)

### Task details

Open a card to see the full task: its fields, description, acceptance checklist and log. From there you can jump to the task's line in the markdown source.

![Task drawer showing fields, acceptance checklist and log](docs/images/task-drawer.png)

### Activity timeline

The timeline gathers every log entry on the board into one feed, newest first, with filters for agent and group.

![Timeline view listing log entries by day](docs/images/timeline.png)

### Dependency graph

The graph draws tasks as nodes and dependencies as arrows, coloured by state. It highlights the critical path, which is the longest chain of unfinished tasks, and marks dependency cycles.

![Graph view with the critical path highlighted](docs/images/graph.png)

### Replay

Replay steps through the board's history on the graph, one log entry at a time. Play it back at 1×, 2× or 4× speed, or scrub to any point to see who did what and when.

![Graph replay stepping through a project of seven tasks, from the first task added to the launch](tools/site/assets/images/replay.gif)

### Agent-safe CLI

- **Atomic claims.** `boardy next --claim` picks the best ready task and claims it in one step, so two agents never take the same task.
- **Leases.** A claim holds a lease that the agent extends with `boardy heartbeat`. If the agent stops, the lease expires and another agent can pick the task up.
- **Locked, atomic writes.** Every command takes an exclusive lock on the board and writes the file atomically, so concurrent agents cannot corrupt it.
- **Machine-readable output.** Every command accepts `--json` and uses distinct exit codes for validation errors, usage errors, conflicts, lock timeouts and missing tasks.
- **Automatic bookkeeping.** Each change appends a timestamped log entry to the task it touches.

### Agent skill

The Boardy skill teaches an agent when to use a board, how to claim and finish tasks, and what each exit code means. Agents that support skills load it when a task involves a board, so you don't have to paste instructions into every prompt. Install it with the `npx skills` command above.

### Validation

`boardy validate` checks a board for problems such as duplicate ids, unknown dependencies, dependency cycles and invalid field values. Every diagnostic has a code and a line number, and all of them are explained in [docs/diagnostics.md](docs/diagnostics.md). The VS Code extension reports the same diagnostics in the editor.

### Editor integrations

- **VS Code:** a preview beside the source, diagnostics in the Problems panel and a status bar summary.
- **JetBrains IDEs:** a split editor with the source on one side and the board on the other, themed to match the IDE.
- **Any other editor:** `boardy view` serves the same live board in a browser, on localhost only.

## What is in the repo

| Package              | What it is                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/core`      | Parser, validator and serializer for the board format. Round-trips files byte for byte.                 |
| `packages/cli`       | The `boardy` command: list, claim, move and complete tasks, validate a board, and serve a live preview. |
| `packages/renderer`  | The board UI shared by every preview host.                                                              |
| `packages/vscode`    | VS Code extension: live preview beside the source, diagnostics and a status summary.                    |
| `packages/jetbrains` | JetBrains plugin: split editor with a live, read-only board preview.                                    |
| `skills/boardy`      | The agent skill, also bundled with the CLI.                                                             |

## Getting started

You need Node 22 or later. Install the `boardy` command from npm:

```sh
npm install --global @agentboardy/cli
boardy --version
```

Then create a board and start adding tasks:

```sh
boardy init plan.board.md --title Plan   # create a board
boardy add "Draft the plan" --agent me   # add a task
boardy list                              # list tasks
boardy view plan.board.md                # live preview in the browser
```

An agent working a board follows a simple loop: take the next ready task, keep its lease alive, then mark it done.

```sh
export BOARDY_AGENT=backend-1
boardy next --claim
boardy heartbeat T-1
boardy done T-1
```

Every command accepts `--json` for machine-readable output. See [docs/cli.md](docs/cli.md) for the full command reference and [docs/agents.md](docs/agents.md) for the guide to brief agents with.

### Editor integrations

Until the extensions are published, build and install them from a checkout. You need pnpm; run `pnpm install` and `pnpm build` first.

- **VS Code:** `pnpm --filter boardy-vscode package` produces a `.vsix` in `packages/vscode/`. Install it with "Extensions: Install from VSIX…".
- **JetBrains:** `pnpm --filter boardy-jetbrains build` produces a plugin archive in `packages/jetbrains/build/distributions/`. Install it with "Install Plugin from Disk…". Details are in [packages/jetbrains/README.md](packages/jetbrains/README.md).

If you use another editor, `boardy view` gives you the same live board in a browser.

### Running the CLI from source

From a checkout, `pnpm install` and `pnpm build`, then `npm install --global ./packages/cli`. This links the global `boardy` to `packages/cli`, so after a later `pnpm build` it runs the new code without reinstalling. To remove it, run `npm uninstall --global @agentboardy/cli`. If you would rather not install anything, run the CLI from the repo root as `pnpm -s boardy <command>` instead.

## Documentation

The docs are also on the website at [nafiulis.me/boardy](https://nafiulis.me/boardy/).

- [docs/format.md](docs/format.md): the `.board.md` format
- [docs/cli.md](docs/cli.md): CLI commands, JSON output and exit codes
- [docs/agents.md](docs/agents.md): how agents should work a board
- [docs/diagnostics.md](docs/diagnostics.md): every validation code and how to fix it

## Contributing

The workflow, gates and commit conventions are in [CONTRIBUTING.md](CONTRIBUTING.md). Run `pnpm verify` before you call work done.

## License

[MIT](LICENSE)

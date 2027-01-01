# The `boardy` CLI

`boardy` is the command-line tool for `.board.md` files. It reads and writes boards with agent-safe semantics: every write is atomic, runs under a lock, and is refused when it would introduce a validation error. Every command accepts `--json`.

The file format itself is documented in [format.md](format.md) and diagnostic codes in [diagnostics.md](diagnostics.md).

## Installation

Install the `boardy` command from npm. It needs Node 22 or later:

```text
npm install --global @agentboardy/cli
```

To run unreleased code, build a checkout of this repository and install from it:

```text
pnpm install
pnpm build
npm install --global ./packages/cli
```

npm links the global `boardy` to `packages/cli`, so rebuilding picks up changes without reinstalling. Remove it with `npm uninstall --global @agentboardy/cli`. Without a global install, run `pnpm -s boardy <command>` from the repository root. The examples below assume `boardy` is on `PATH`.

The CLI bundles the board parser into `dist/boardy.js` and copies the preview assets next to it, so its only runtime dependency is `commander`. A tarball from `pnpm pack` in `packages/cli` installs the same way: `npm install --global ./agentboardy-cli-1.0.1.tgz`.

## Conventions

The examples in this document are executed by `packages/cli/src/cli-doc.test.ts`, which runs every `sh` block in document order inside a scratch directory. That directory holds a copy of `examples/minimal.board.md` named `plan.board.md`, and `BOARDY_NOW` is set to `2026-11-30T21:00:00Z`. A trailing `# exit N` comment states the expected exit code; without it an example must exit 0. The `text` blocks show sample output or setup commands and are not executed. Examples never touch `boardy.board.md` or any other real board.

## Board discovery

The board file is chosen in this order:

1. `--file <path>` on the command line.
2. The `BOARDY_FILE` environment variable.
3. The single `*.board.md` file in the current directory.

Relative paths are resolved against the current directory. If the current directory has no `*.board.md` file, or more than one, and neither `--file` nor `BOARDY_FILE` is set, the command fails with exit code 2. `init` is the exception: it names the file it creates and does no discovery.

```sh
boardy list
BOARDY_FILE=plan.board.md boardy list
```

## Environment variables

| Variable              | Purpose                                                                                                                                                    | Default                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `BOARDY_FILE`         | Board file to use when `--file` is not given.                                                                                                              | Single `*.board.md` in the current directory.          |
| `BOARDY_AGENT`        | Agent id used when `--agent` is not given. Must match `^[a-z0-9][a-z0-9_-]*$`.                                                                             | None; commands that need an identity fail with exit 2. |
| `BOARDY_NOW`          | ISO-8601 timestamp used as "now" for leases, log entries and derived state. Intended for tests and replay. An unparseable value is a usage error (exit 2). | The real clock.                                        |
| `BOARDY_LOCK_TIMEOUT` | How long a write waits for the board lock, in milliseconds. A non-negative integer; anything else is a usage error (exit 2).                               | `5000`                                                 |

`--agent` and `--file` take precedence over their environment variables.

```sh
BOARDY_FILE=plan.board.md BOARDY_AGENT=a1 boardy claim T-001
BOARDY_LOCK_TIMEOUT=500 boardy heartbeat T-001 --agent a1
BOARDY_NOW=2026-11-30T21:00:00Z boardy list --json
```

## Global options

| Option          | Meaning                                                                        |
| --------------- | ------------------------------------------------------------------------------ |
| `--json`        | Emit exactly one JSON document on stdout. Human text is not written to stdout. |
| `--file <path>` | Board file. See [Board discovery](#board-discovery).                           |
| `--agent <id>`  | Agent id. Overrides `BOARDY_AGENT`.                                            |
| `-V, --version` | Print the version.                                                             |
| `-h, --help`    | Print help for the command.                                                    |

## Exit codes

| Code | Meaning                                                                                                                                                                | JSON `error.code` |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| 0    | Success.                                                                                                                                                               | (none)            |
| 1    | Validation failure: `validate` found errors, or a write would introduce one.                                                                                           | `validation`      |
| 2    | Usage error: bad arguments, missing or invalid agent identity, ambiguous or missing board, unreadable file, invalid environment value, refusal to overwrite in `init`. | `usage`           |
| 3    | Conflict: the task is held by another agent, blocked by dependencies, its acceptance is incomplete, or the WIP limit is reached.                                       | `conflict`        |
| 4    | The board lock was not acquired within `BOARDY_LOCK_TIMEOUT`.                                                                                                          | `lock_timeout`    |
| 5    | Not found: unknown task id, acceptance item or column.                                                                                                                 | `not_found`       |

## JSON output

With `--json`, stdout contains exactly one document. Success:

```json
{ "ok": true, "command": "list", "data": {} }
```

Failure:

```json
{ "ok": false, "command": "claim", "error": { "code": "conflict", "message": "..." } }
```

Validation refusals and `validate` failures may add a top-level `diagnostics` array of `{code, severity, message, line?}` objects. Failures still exit with the code from the table above. The full schema is `schema/cli-output.schema.json`. Each command section below lists the shape of its `data` member.

Timestamps are ISO-8601 strings. `null` means the field is not set.

```sh
boardy --json show T-404 # exit 5
```

## Commands

The sections below cover every registered command, in the order they appear in `boardy --help`, except `view`, which is documented last.

## boardy list

List tasks in file order with their derived state.

Options:

- `--state <state>`: keep only tasks in one derived state: `ready`, `blocked`, `claimed`, `stale`, `done` or `idle`.
- `--agent <id>`: keep only tasks owned by the agent.
- `--group <g>`: keep only tasks in the group.

Exit codes: 0 on success; 2 for an invalid `--state` or a board problem.

JSON `data`: `{"tasks": [TaskSummary]}`, where `TaskSummary` is `{id, title, status, agent, group, state}`.

```sh
boardy list
boardy list --state blocked --json
boardy list --state bogus # exit 2
```

```text
T-001	Draft the plan	ready	-	ready
T-002	Review the plan	backlog	-	blocked
```

## boardy next

Select the best ready task: highest priority first, then file order. Without `--claim` it only reports the choice. With `--claim` it also claims the task in the same transaction.

Options:

- `--claim`: claim the selected task atomically.
- `--reclaim`: also consider stale tasks.
- `--group <g>`: restrict candidates to a group.
- `--agent <id>`: agent id; required with `--claim`.

Exit codes: 0 on success, including when nothing is ready (`task` is `null`); 2 for usage errors; 3 or 4 when `--claim` cannot write. The `--claim` example is in [release](#boardy-release), where a ready task exists.

JSON `data`: `{"task": TaskSummary | null}`. With `--claim`, `data` also carries `"claim": {task, status, agent, lease}`, and `task.status` and `task.state` describe the claimed task.

```sh
boardy next --json
```

## boardy show

Show one task, including its lease, dependencies, acceptance items and log.

Arguments: `<id>`, the task id.

Exit codes: 0 on success; 5 if the task does not exist.

JSON `data`: `{"task": TaskDetail}`, where `TaskDetail` has the fields of `TaskSummary` plus `lease`, `depends` (array of ids), `priority`, `tags` (array), `created`, `updated`, `acceptance` (`{done, total, items: [{text, checked}]}`) and `log` (array of `{timestamp, agent, message}`).

```sh
boardy show T-002
boardy show T-999 # exit 5
```

```text
T-002 Review the plan
state: blocked
status: backlog
agent: -
group: -
lease: -
depends: T-001
priority: -
acceptance: 0/2
  [ ] Reviewer has read the draft
  [ ] Open questions are listed
log:
  2026-11-30T09:00:00Z planner: created
```

## boardy claim

Claim a task: move it to the active column and take a lease, which lasts 30 minutes unless extended by `heartbeat`. Claiming a task you already hold succeeds and renews the lease.

Arguments: `<id>`, the task id.

Options:

- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing or invalid agent; 3 when the task is held by another agent with a live lease, or is blocked by unfinished dependencies; 5 when the task does not exist.

JSON `data`: `{task, status, agent, lease}`, plus `reclaimedFrom` when a stale claim was taken over.

```sh
boardy claim T-001 --agent a1
boardy claim T-001 --agent a2 # exit 3
boardy claim T-404 --agent a1 # exit 5
```

```text
T-001: claimed by a1 until 2026-11-30T21:30:00Z
```

## boardy heartbeat

Extend the lease of a task you own. Run it periodically while working so that other agents do not treat the claim as stale.

Arguments: `<id>`, the task id.

Options:

- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing agent; 3 when you do not own the task; 5 when the task does not exist.

JSON `data`: `{task, agent, lease}`.

```sh
BOARDY_LOCK_TIMEOUT=500 boardy heartbeat T-001 --agent a1
boardy heartbeat T-001 --agent a2 # exit 3
```

## boardy check

Toggle the n-th acceptance item of a task. Items are numbered from 1 in the order they appear in the task.

Arguments: `<id>` the task id, and `<n>` the 1-based item number.

Options:

- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing agent; 5 when the task or item does not exist.

JSON `data`: `{task, item, checked, done, total}`, where `checked` is the item's new state and `done`/`total` count the acceptance items.

```sh
boardy check T-002 1 --agent a1
boardy check T-002 3 --agent a1 # exit 5
```

```text
T-002: item 1 checked (1/2)
```

## boardy log

Append a Log entry for a task, attributed to the calling agent. Newlines in the message become spaces.

Arguments: `<id>` the task id, and `<message>` the text.

Options:

- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing agent; 5 when the task does not exist.

JSON `data`: `{task, entry: {timestamp, agent, message}}`.

```sh
boardy log T-001 "drafting outline" --agent a1
```

## boardy move

Move a task to a column. The column's WIP limit is enforced unless `--force` is given. Moving a task that another agent holds is refused.

Arguments: `<id>` the task id, and `<column>` the target column id.

Options:

- `--force`: override the WIP limit.
- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing agent; 3 when another agent holds the task or the WIP limit is reached; 5 when the task or column does not exist.

JSON `data`: `{task, status}`.

```sh
boardy move T-001 doing --agent a1 --json
boardy move T-001 nowhere --agent a1 --json # exit 5
```

## boardy done

Complete a task by moving it to the `done` column. The task's acceptance items must all be ticked, unless `--force` is given, in which case the override is recorded in the Log. With `--review` the task moves to the `review` column instead, and the acceptance gate does not apply.

Arguments: `<id>` the task id.

Options:

- `--review`: move to the review column instead.
- `--force`: override the acceptance gate.
- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing agent; 3 when the task is held by another agent or has unticked acceptance items; 5 when the task does not exist.

JSON `data`: `{task, status}`.

```sh
boardy done T-002 --agent a1 # exit 3
boardy check T-002 2 --agent a1
boardy done T-002 --agent a1
boardy done T-001 --review --agent a1 --json
```

```text
T-002: moved to done
```

## boardy release

Clear the agent and lease from a task you own and return it to the `ready` column, so another agent can pick it up.

Arguments: `<id>` the task id.

Options:

- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a missing agent; 3 when another agent holds the task; 5 when the task does not exist.

JSON `data`: `{task, status}`.

```sh
boardy release T-001 --agent a2 # exit 3
boardy release T-001 --agent a1 --json
boardy next --claim --agent a2 --json
```

## boardy add

Append a new task and print its id. The task is validated before it is written, and the write is refused if it introduces a validation error.

Arguments: `<title>`, a single-line title.

Options:

- `--depends <ids>`: comma-separated task ids this task depends on.
- `--group <g>`: group name.
- `--priority <p>`: one of `low`, `medium`, `high` or `urgent`.
- `--status <column>`: column id (default: the first backlog column).
- `--id <id>`: explicit task id (default: generated).
- `--prefix <P>`: prefix for the generated id, such as `OPS` for `OPS-7`. Must match `[A-Za-z][A-Za-z0-9]*`. Default: the board's `id_prefix`, or `T` when the board sets none. Ignored when `--id` is given.
- `--agent <id>`: agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 1 when the new task would introduce a validation error, such as an unknown dependency or an invalid `--priority`; 2 for a missing agent or an invalid `--prefix` (the error code is `usage`).

JSON `data`: `{task: {id, title, status}}`. A refusal adds `diagnostics` (see [JSON output](#json-output)).

```sh
boardy add "Ship it" --agent a1 --id T-010 --priority urgent --group ops --status ready
boardy add "Orphan" --agent a1 --depends T-404 # exit 1
boardy add "No agent" # exit 2
boardy add "Deflake watcher" --prefix OPS --agent a1
boardy add "Bad prefix" --prefix 9x --agent a1 # exit 2
```

```text
T-010
OPS-1
```

## boardy agent

Manage the board's agent registry, the `agents` map in the frontmatter (see [format.md](format.md#4-agent-registry)). The subcommands are `add`, `remove`, `usage` and `list`. `add`, `remove` and `usage` go through the standard lock and transaction, and they change only the registry's lines. They append no Log entry, because no task is affected.

Agent ids must match `[a-z0-9][a-z0-9_-]*`. Any other id is refused.

### boardy agent add

`boardy agent add <id> [--model <m>] [--role <r>] [--name <n>]` registers an agent. If the id is already registered, its entry is replaced, not merged: fields you leave out are dropped, except `tokens`, which is kept. A board with no `agents` key gets one.

Options:

- `--model <m>`: model name.
- `--role <r>`: role, such as `backend` or `orchestrator`.
- `--name <n>`: display name.
- `--agent <id>`: acting agent id (default: `BOARDY_AGENT`). This is not the id being registered.

Exit codes: 0 on success; 2 for an invalid agent id, or a missing acting agent.

JSON `data`: `{agent: {id, model?, role?, name?}}`. Only the fields you set appear.

### boardy agent remove

`boardy agent remove <id> [--force]` removes the entry for `<id>`. It never changes tasks.

If tasks still reference the agent, the command refuses with exit 3 and names them. The file is unchanged. Pass `--force` to remove the entry anyway. The tasks keep their `agent` values, so `boardy validate` then reports `BD110` for each of them.

Removing an id that is not registered succeeds and changes nothing.

Options:

- `--force`: remove the entry even when tasks still reference the agent.
- `--agent <id>`: acting agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for an invalid agent id, or a missing acting agent; 3 when tasks still reference the agent and `--force` is not given.

JSON `data`: `{id}`.

### boardy agent usage

`boardy agent usage <id> <tokens> [--set]` adds `<tokens>` to the agent's recorded token count, treating a missing count as 0, and prints the new total. With `--set` it replaces the count instead. The current count is read inside the transaction, so concurrent increments do not lose updates. No Log entry is appended.

`<tokens>` must be a non-negative integer. A value such as `-3` is refused.

Options:

- `--set`: replace the recorded count instead of adding to it.
- `--agent <id>`: acting agent id (default: `BOARDY_AGENT`).

Exit codes: 0 on success; 2 for a value that is not a non-negative integer, or a missing acting agent; 5 when the agent is not registered. On a failure the file is unchanged.

JSON `data`: `{id, tokens}`.

```sh
boardy agent add usage-1 --model haiku --agent a1
boardy agent usage usage-1 250 --agent a1
boardy agent usage usage-1 100 --agent a1
boardy agent usage usage-1 40 --set --agent a1 --json
boardy agent usage usage-1 -3 --agent a1 # exit 2
boardy agent usage ghost-1 10 --agent a1 # exit 5
boardy agent remove usage-1 --agent a1
```

### boardy agent list

`boardy agent list` prints the registry in file order, one agent per line: id, model, role and name, with `-` for a missing field. It takes no options beyond the global ones. A board with no registry lists nothing.

Exit codes: 0 on success; 2 when no board is found.

JSON `data`: `{agents: [{id, model?, role?, name?}]}`.

```sh
boardy agent add orchestrator --role orchestrator --agent a1
boardy agent add haiku-1 --model haiku --role backend --name "Haiku One" --agent a1
boardy agent add "Bad Id" --agent a1 # exit 2
boardy agent list
boardy agent list --json
boardy add "Agent demo" --id T-020 --agent a1 --status ready
boardy claim T-020 --agent haiku-1
boardy agent remove haiku-1 --agent a1 # exit 3
boardy agent remove haiku-1 --force --agent a1
boardy agent remove orchestrator --force --agent a1
```

```text
orchestrator	-	orchestrator	-
haiku-1	haiku	backend	Haiku One
```

## boardy skill

Manage the Boardy agent skill, a `SKILL.md` file that teaches a coding agent how to work a board. Added after version 1.0.1. With an older version, run `npx skills add gamesbrainiac/boardy --skill boardy` instead.

### boardy skill install

Write the skill bundled with the CLI to `<dir>/boardy/SKILL.md`, creating missing directories. The command needs neither a board nor an agent id.

Options:

- `--dir <path>`: skills directory, relative to the current directory (default: `.claude/skills`, where Claude Code looks). Use `.agents/skills` for agents that read that directory.
- `--force`: replace an existing skill that differs from the bundled one. Use it to update the skill after you upgrade the CLI.

Exit codes: 0 on success, including when the skill is already up to date; 2 when the file exists with different content and `--force` is missing, or when it cannot be written.

JSON `data`: `{file, status}`, the absolute path and one of `created`, `updated` or `unchanged`.

```sh
boardy skill install
boardy skill install --dir .agents/skills --json
```

```text
created .claude/skills/boardy/SKILL.md
```

## boardy validate

Check the board and print every diagnostic. The board is the one chosen by [board discovery](#board-discovery); `validate` takes no file argument, so use `--file` for another board.

Exit codes: 0 when the board has no errors (warnings are allowed); 1 when any diagnostic is an error; 2 when the board cannot be read.

JSON `data` on success: `{file, errors, warnings}`. On failure the document has `ok: false` and a `diagnostics` array with one `{code, severity, message, line}` entry per diagnostic.

```sh
boardy validate
boardy --json validate
```

```text
{"ok":true,"command":"validate","data":{"file":"/abs/path/plan.board.md","errors":0,"warnings":0}}
```

## boardy view

Serve a live, read-only preview of a board on `127.0.0.1` and open it in the browser. The command runs until it is stopped, so it is not part of the executed examples. Full guide, including editor tips: [packages/cli/README.md](../packages/cli/README.md).

Arguments: `[file]`, the board file (default: the board chosen by discovery).

Options:

- `--port <n>`: port to listen on (default: 4387). If the default is taken, a free port is used; an explicit `--port` that is taken is an error. `--port 0` asks the OS for a free port.
- `--no-open`: print the URL without opening the browser.

The server binds to `127.0.0.1` only. The page follows `/events` (Server-Sent Events), so an edit to the file appears within one second, including when a watcher event is dropped (1s safety poll). If the file is deleted or renamed away, the page shows a "Board file not found" notice and keeps the last board until the file reappears. Activating a task's reveal action prints `<path>:<line>` on stdout.

The page has three views, switched with the tabs at the top: **Board** (the columns, with swimlanes by none, group or agent), **Timeline** (every task log entry, newest first, with agent and group filters), and **Graph** (the dependency graph, with the critical path highlighted and cycle edges dashed). The Board view's lane control and the graph's keyboard model are described in [packages/renderer/README.md](../packages/renderer/README.md#views). The Graph view also has a replay mode. It steps through the board's transition history one event at a time, with 1×, 2× and 4× playback and keyboard controls. See [packages/renderer/README.md](../packages/renderer/README.md#graph-replay). Replay is read-only and never changes the file. The view is not stored between runs; each page load starts on Board.

Exit codes: 0 when the server stops (Ctrl-C or SIGTERM closes it); 2 for a missing or ambiguous board, an invalid port, or an explicit port that is in use.

JSON `data`: `{url}`, printed once the server is listening.

```text
boardy view --no-open --port 4400
```

## boardy init

Create a minimal valid board. It never overwrites an existing file.

Arguments: `[file]`, the board file to create (default: a slug of the title plus `.board.md`).

Options:

- `--title <t>`: board title.

Exit codes: 0 on success; 2 when the file exists or cannot be created.

JSON `data`: `{file}`, the absolute path created.

`init` is the last command in this document because it creates a second board file, which would make later discovery ambiguous.

```sh
boardy init fresh.board.md --title Fresh
boardy init fresh.board.md # exit 2
```

```text
created fresh.board.md
```

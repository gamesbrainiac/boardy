# Agent guide

This guide is for AI agents (and the orchestrators that brief them) that pick up tasks from a Boardy board with the `boardy` CLI. Follow it exactly. Every state change goes through the CLI. Never edit the board file by hand while other agents may be running.

The examples below assume `boardy` is on `PATH`. See [Installation](cli.md#installation) to install it. Without a global install, run the CLI from the repository root as `pnpm -s boardy <command>`.

Agents that support skills can load a short version of this guide by themselves. Install the [Boardy skill](https://github.com/gamesbrainiac/boardy/blob/main/skills/boardy/SKILL.md) in your project:

```sh
npx skills add gamesbrainiac/boardy --skill boardy
```

## 1. Environment

Set these before you run any command:

```sh
export BOARDY_AGENT=backend-1                  # your agent id: [a-z0-9][a-z0-9_-]*
export BOARDY_FILE=/abs/path/to/plan.board.md  # the board to work on
```

- `BOARDY_AGENT` is your identity. Every mutating command needs it, either from this variable or from `--agent <id>`. `--agent` wins when both are set. If the board has an `agents:` registry, your id should be in it. `boardy validate` warns when it is not.
- `BOARDY_FILE` picks the board. Without it, the CLI uses `--file <path>`, or the single `*.board.md` in the current directory. If it finds zero or several boards, it exits 2.

## 2. The agent loop

### Step 0: register yourself, once, before your first claim

If the board has an `agents:` registry and your id is not in it, register yourself before you claim anything:

```sh
boardy agent list --json                     # is BOARDY_AGENT among data.agents[].id?
boardy agent add backend-1 --model sonnet --role backend
```

Why: once a board has a registry, every task whose `agent` is not in it gets `BD110 unknown-agent` (a warning). Without an entry, each task you claim is flagged, `boardy validate` cannot tell who holds it, and the orchestrator sees no model or role for you. `boardy agent add` is the supported way to register; do not add the entry by hand. If your entry already exists, skip this step. Re-running `agent add` replaces the entry with the fields you pass, but keeps a recorded `tokens` count.

If you need a task that is not in the plan, create it with `boardy add`. Without `--prefix` it takes the board's `id_prefix` (`T` when unset). Pass `--prefix <P>` to use a different prefix, for example `boardy add "Triage flaky test" --prefix OPS --agent backend-1`.

Run these steps in order for each task.

```sh
# 1. Claim the best ready task (highest priority, then file order).
boardy next --claim --json

# 2. Read the task and its acceptance items.
boardy show T-001

# 3. Do the work.

# 4. While you work, extend the lease. The default lease is 30m.
#    Run this at least every 20 minutes during long jobs.
boardy heartbeat T-001

# 5. Log milestones as you reach them. Keep each message to one line.
boardy log T-001 "parser done, starting tests"

# 6. As each acceptance item is met, tick it. "check" toggles item n (1-based),
#    so running it twice unticks the item again.
boardy check T-001 1
boardy check T-001 2

# 7. Finish. Use --review when a reviewer must look before the task is done.
boardy done T-001 --review
#    or, when all acceptance items are ticked:
boardy done T-001
```

If you must stop before finishing, release the task so another agent can take it:

```sh
boardy log T-001 "aborting: upstream API is down"
boardy release T-001
```

Notes on the loop:

- `next --claim` returns `"task": null` (exit 0) when nothing is ready. Stop, or wait and try again later. Do not invent work.
- `claim <id>` claims one specific task. Re-claiming a task you already own refreshes its lease.
- `done` clears your lease and keeps your id on the task for attribution.

## 3. Exit codes

Check the exit code of every command. Read the error message on stderr, or `error` in `--json` output.

| Code | Meaning                                                                                                            | What to do                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| 0    | Success                                                                                                            | Continue.                                                                                                                |
| 1    | Board has validation errors                                                                                        | Run `boardy validate` and report it. Do not work around it.                                                              |
| 2    | Usage error: missing agent id, no or several boards, bad id, file exists                                           | Fix the command or environment. Do not retry it unchanged.                                                               |
| 3    | Conflict: another agent owns the task, the task is blocked, a WIP limit is full, or an acceptance item is unticked | Pick another task with `boardy next --claim`. For an unticked item, finish the item first.                               |
| 4    | Lock timeout: another process held the board lock too long                                                         | Wait a few seconds (for example, `sleep 2`) and retry the same command. Retry up to about 5 times, then stop and report. |
| 5    | Not found: unknown task id, acceptance item number, or column                                                      | Check the id with `boardy list`, or the item count with `boardy show <id>`. Do not guess new ids.                        |

Exit 3 is not a failure of your work. It means the board state changed under you. Move on with `next`. Do not retry the same claim in a loop.

## 4. The acceptance gate and `--force`

`boardy done <id>` (without `--review`) refuses with exit 3 while any acceptance item is unticked. It lists the unticked items.

The right responses, in order:

1. Do the missing work, then `boardy check <id> <n>` for each item.
2. If the work needs a second look, use `boardy done <id> --review`. `--review` is not gated.
3. Use `--force` only when an item genuinely does not apply, and only when your orchestrator agrees. `--force` is almost never acceptable.

When you use `--force`, log the reason first. The CLI records the unticked items in the Log, but it does not record your reason, so write it yourself:

```sh
boardy log T-001 "force-done: item 2 does not apply, the endpoint was removed in T-000"
boardy done T-001 --force
```

The CLI's own Log entry then lists the items that were still unticked, so the reason and the list both appear in the log.

Always log the reason before `--force`. Never use `--force` to get past a conflict (exit 3 from a claim, WIP, or block). Those are not gate failures.

## 5. Rules

- **Never hand-edit the board while other agents run.** Hand edits can be lost or can race the CLI's lock. Use `boardy` for every state change: claim, heartbeat, log, check, move, release, done, add, agent.
- **Parse output with `--json`.** Text output may change. Every command prints one JSON document on stdout with `--json`:
  - success: `{"ok":true,"command":"claim","data":{...}}`
  - failure: `{"ok":false,"command":"claim","error":{"code":"conflict","message":"..."}}`
- **Read, don't write, what you don't own.** Use `boardy show` and `boardy list` freely. Mutate only the tasks you claimed.
- **Keep log lines to one line.** Newlines become spaces.
- **Stay within your lease.** If you cannot finish within the lease, heartbeat. If you cannot continue at all, release.

## 6. Prompt snippet for subagent briefs

Paste this into a subagent brief. Replace the placeholders in angle brackets.

```text
You are agent <AGENT_ID>, working on the Boardy board at <ABSOLUTE_BOARD_PATH>.

Set up:
  export BOARDY_AGENT=<AGENT_ID>
  export BOARDY_FILE=<ABSOLUTE_BOARD_PATH>

Use the boardy CLI for every board change. Never edit the board file by hand.
Parse output with --json.

Loop:
  1. boardy next --claim --json        (if task is null, stop and report "no work")
  2. boardy show <ID>                  (read the task and its acceptance items)
  3. Do the work. Run boardy heartbeat <ID> at least every 20 minutes.
  4. boardy log <ID> "<milestone>"     (one line per milestone)
  5. boardy check <ID> <n>             (tick each acceptance item as it is met)
  6. boardy done <ID> --review         (or boardy done <ID> when every item is ticked)

Exit codes:
  0  ok
  3  conflict: run boardy next --claim again to pick another task
  4  lock timeout: sleep 2 seconds and retry, up to 5 times, then report
  5  not found: check the id with boardy list --json, do not guess
  2  usage error: fix the command, do not retry it unchanged

Never use --force on done. If you believe an acceptance item does not apply,
log the reason with boardy log, then report to the orchestrator and stop.

If you must abort: boardy log <ID> "aborting: <reason>" then boardy release <ID>.
Report back with the task id, its final status, and any blockers.
```

## 7. Orchestrators: recording usage

Each registry entry can carry a `tokens` count, the tokens that agent has spent. The CLI does not measure it. The orchestrator records it from the usage figure each subagent reports.

- **After you accept a subagent's task**, record that run's reported total:

  ```sh
  boardy agent usage backend-1 1834221 --agent orchestrator
  ```

- **When you resume a subagent**, its reported figure is cumulative for that agent. Add only the increase since your last recording. Keep the last figure you recorded for each agent, then record the difference:

  ```sh
  # reported 2100000 now; 1834221 was recorded last time
  boardy agent usage backend-1 265779 --agent orchestrator
  ```

- **Your own usage is not recorded.** No figure is reported to you for your own run, so leave your id unrecorded rather than guessing.

`agent usage` adds to the count and prints the new total. Use `--set` only to correct a count you recorded wrongly. Recording writes no Log entry.

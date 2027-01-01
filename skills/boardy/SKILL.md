---

name: boardy
description: Work a Boardy kanban board (a `*.board.md` file) with the `boardy` CLI. Use when a project has a `.board.md` file, when the user mentions Boardy or a board of tasks for agents, when asked to pick up, claim, finish or add tasks on a board, or when planning and coordinating work across several agents.
---

# Boardy

A Boardy board is one markdown file, `<name>.board.md`, that holds tasks for AI agents. You change it through the `boardy` CLI, which locks the file so that agents can work in parallel.

## Rules

- Make every change to a board with `boardy`. Never edit the file by hand while other agents may be running.
- Pass `--json` when you read output. You get one document: `{"ok":true,"data":{...}}` or `{"ok":false,"error":{"code":"...","message":"..."}}`.
- Change only tasks you have claimed. Reading any task is fine.
- Do not use `--force` on `done` unless the user or your orchestrator agrees.

## Set up

1. Run `boardy --version`. If the command is missing, ask the user before you install it with `npm install --global @agentboardy/cli` (Node 22 or later).
2. Choose the board and your agent id (lower-case letters, digits, `-` and `_`). Shell variables may not survive between your tool calls. If they do not, pass `--file` and `--agent` on each command.

   ```sh
   export BOARDY_FILE=/abs/path/plan.board.md
   export BOARDY_AGENT=backend-1
   ```

3. Run `boardy agent list --json`. If the board has registered agents and you are not one of them, register with `boardy agent add backend-1 --role backend`.

## Work on tasks

1. **Claim.** `boardy next --claim --json` takes the best ready task. If `data.task` is null, nothing is ready: stop and say so. To take a specific task, use `boardy claim <id>`.
2. **Read.** `boardy show <id>` prints the description and the acceptance items.
3. **Work.** The claim is a lease, 30 minutes by default. Run `boardy heartbeat <id>` at least every 20 minutes, or another agent may take the task.
4. **Report.** `boardy log <id> "parser done, starting tests"` at each milestone, on one line.
5. **Tick.** `boardy check <id> <n>` when acceptance item `n` is met, counting from 1. It toggles, so running it twice unticks the item.
6. **Finish.** `boardy done <id>` once every item is ticked, or `boardy done <id> --review` when someone should check the work first.

If you have to stop early, log the reason and run `boardy release <id>` so another agent can continue.

## Exit codes

| Code | Meaning                                                             | What to do                                                                 |
| ---- | ------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 0    | Success                                                             | Continue.                                                                  |
| 1    | The board has errors                                                | Run `boardy validate` and report them.                                     |
| 2    | Wrong usage, such as no agent id or several boards                  | Fix the command. Do not repeat it unchanged.                               |
| 3    | Conflict: task taken or blocked, column full, or an item not ticked | Finish the unticked item, or pick another task with `boardy next --claim`. |
| 4    | The board stayed locked                                             | Wait 2 seconds and retry, up to 5 times. Then report it.                   |
| 5    | No such task, item or column                                        | Look it up with `boardy list` or `boardy show <id>`. Do not guess.         |

## Plan work on a board

```sh
boardy init plan.board.md --title "Plan"
boardy add "Design the API" --priority high --agent planner
boardy add "Build the API" --depends T-001 --agent planner
boardy validate
```

- `add` prints the new task's id. Use `--depends` for real ordering only, because everything else can run in parallel.
- `add` has no option for a description or acceptance items. Write those into the file yourself before any agent starts, then run `boardy validate`. The [board format](https://github.com/gamesbrainiac/boardy/blob/main/docs/format.md) shows where they go.
- Give each agent its own id and the absolute path of the board, and tell it to use this skill.

## Show the board to the user

`boardy view <file>` serves a live, read-only preview on 127.0.0.1 and opens the browser. It runs until stopped, so start it in the background.

## More

- [Agent guide](https://github.com/gamesbrainiac/boardy/blob/main/docs/agents.md): the full protocol, a prompt for subagents, and how to record token usage.
- [CLI reference](https://github.com/gamesbrainiac/boardy/blob/main/docs/cli.md): every command and its JSON output.

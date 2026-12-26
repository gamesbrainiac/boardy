# @agentboardy/cli

The `boardy` command-line tool for `.board.md` files. This README covers `boardy view`, the live preview server. The full command reference is in [docs/cli.md](https://github.com/gamesbrainiac/boardy/blob/main/docs/cli.md).

Install it with Node 22 or later:

```sh
npm install --global @agentboardy/cli
boardy --version
```

To run it from a checkout instead, see [Installation](https://github.com/gamesbrainiac/boardy/blob/main/docs/cli.md#installation).

## boardy view

`boardy view` serves a live, read-only preview of one board in your browser. It re-renders as the file changes on disk, so you can keep a board open while agents or editors update it.

```sh
boardy view plan.board.md
```

The command prints the preview URL, opens it in the default browser, and keeps running until you stop it:

```text
http://127.0.0.1:4387/
```

### Usage and flags

```text
boardy view [file] [--port <n>] [--no-open]
```

- `[file]` is the board to preview. When omitted, `boardy` uses the board chosen by normal discovery: `--file`, then `BOARDY_FILE`, then the single `*.board.md` in the current directory. Zero or several matches is a usage error.
- `--port <n>` sets the port to listen on. The default is `4387`. If the default is taken, `boardy view` falls back to a free port chosen by the OS and prints the URL it got. If you pass `--port` explicitly and that port is taken, the command fails instead of falling back. `--port 0` always asks the OS for a free port. Values outside `0`–`65535` are a usage error.
- `--no-open` prints the URL without launching a browser. Use it in scripts, over SSH, or when you only want the URL.

### Network binding

The server listens on `127.0.0.1` only. It is not reachable from other machines on your network. Any other path or method gets a 404.

### Live updates

The page subscribes to `/events`, a Server-Sent Events stream on the same origin. Each save of the board pushes the new file text to the page, which re-renders in place. A reconnecting page receives the current state immediately, so it is never stale after a reconnect.

Changes reach the page within one second. The file watcher reacts to filesystem events, and a safety poll checks the file's identity, size and modification time once per second in case an event is dropped. An unchanged file sends nothing.

If the board file is deleted or renamed away, the page shows a "Board file not found" notice and keeps the last rendered board on screen. When a file reappears at the same path, the notice clears and live updates resume.

### Reveal: jump from the page to a line

Activating a task's reveal action in the page sends its heading line to the server. The server prints one line to stdout:

```text
plan.board.md:22
```

The path is relative to the current directory when the board is inside it, and absolute otherwise. The line is the task's heading line, counted from 1. Requests with a malformed body are rejected with 400 and print nothing.

Because the output is plain `path:line`, your terminal or editor can use it to jump to the task (see [Editor tips](#editor-tips)).

### Exit codes

| Code | Meaning                                                                                                              |
| ---- | -------------------------------------------------------------------------------------------------------------------- |
| 0    | The server stopped, for example after Ctrl-C.                                                                        |
| 2    | Usage error: the board file is missing or ambiguous, the port is invalid, or an explicit `--port` is already in use. |

### Stopping it

Press Ctrl-C (SIGINT) or send SIGTERM. The server closes open page connections, stops watching the file, and exits with code 0. The open browser tab keeps its last board and shows the connection as reconnecting. Start `boardy view` again and reload the tab to resume.

## Editor tips

`boardy view` does not integrate with any editor. It works next to one. These tips use only the standard behaviour of each tool, and the commands assume the editor's command-line launcher is installed.

- **Terminal split.** Run `boardy view` in one pane or terminal tab and your editor in another. Edit the `.board.md` file in the editor, and the page updates within a second. Reveal lines print in the `boardy view` pane as `path:line`. Some terminals can make `path:line` text clickable; check whether yours does.
- **Vim and Neovim.** Open a file at a line with `+<line>`:

  ```sh
  vim +22 plan.board.md
  nvim +22 plan.board.md
  ```

  To jump to the line from a reveal, substitute the number from the printed `path:line`.

- **Zed.** The `zed` command accepts `path:line` directly:

  ```sh
  zed plan.board.md:22
  ```

- **JetBrains IDEs (IntelliJ IDEA and others).** There is no required integration. Open the board in the IDE, then use Navigate > Line/Column and enter the line number from the reveal output.

Reveal prints one line per activation and never opens an editor for you. Opening the editor is up to you.

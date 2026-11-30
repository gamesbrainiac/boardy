# live-preview Specification

## Purpose

Defines `boardy view`, a local preview server that renders a `.board.md` file in a browser and updates it live as agents edit the file. It works alongside any editor or IDE without a native integration.

## Requirements

### Requirement: Start preview server
`boardy view [file] [--port <n>] [--no-open]` SHALL serve a page rendering the board and print its URL. When `file` is omitted, it SHALL use the single `*.board.md` in the current directory and fail if there are zero or several. The default port SHALL be 4387, falling back to a free port if taken. Without `--no-open`, it SHALL open the URL in the default browser.

#### Scenario: Serve a board file
- **GIVEN** a valid file `plan.board.md`
- **WHEN** `boardy view plan.board.md --no-open` runs
- **THEN** it prints a `http://127.0.0.1:<port>/` URL and the page renders the board

#### Scenario: Ambiguous board file
- **GIVEN** a directory with `a.board.md` and `b.board.md`
- **WHEN** `boardy view --no-open` runs with no file argument
- **THEN** it exits with code 2 and lists both files

#### Scenario: Missing file
- **WHEN** `boardy view missing.board.md --no-open` runs
- **THEN** it exits with code 2 and reports the file was not found

#### Scenario: Port in use
- **GIVEN** port 4387 is already bound
- **WHEN** `boardy view plan.board.md --no-open` runs without `--port`
- **THEN** it serves on another free port and prints that URL

### Requirement: Loopback only
The server SHALL bind only to 127.0.0.1. It SHALL serve only the page, the renderer bundle, and the event stream for the given file, and SHALL respond 404 to any other path, including traversal attempts.

#### Scenario: Path traversal rejected
- **GIVEN** a running preview server
- **WHEN** a client requests `/../../etc/passwd`
- **THEN** the response status is 404

### Requirement: Live updates
The server SHALL watch the file and, within 500ms of a saved change, push the full new contents to connected pages over Server-Sent Events. Bursts of changes SHALL be debounced to at most one push per 100ms.

#### Scenario: Page updates on file change
- **GIVEN** a browser showing `plan.board.md` with T-001 in ready
- **WHEN** the file is rewritten with T-001 in doing
- **THEN** within 500ms the page shows T-001 in the doing column without a reload

### Requirement: File deletion and rename
When the watched file is deleted or renamed away, the page SHALL show a "file not found" notice while keeping the last rendered board. When a file reappears at the path, it SHALL resume live updates.

#### Scenario: File deleted then restored
- **GIVEN** a browser showing `plan.board.md`
- **WHEN** the file is deleted and then recreated with new content
- **THEN** the page first shows the "file not found" notice and then renders the new content

### Requirement: Reveal prints location
When a page sends a reveal event, the server SHALL print `<path>:<line>` to stdout so terminals and editors can link to it.

#### Scenario: Reveal prints file and line
- **GIVEN** a running preview of `plan.board.md` whose task T-003 heading is on line 22
- **WHEN** the user activates T-003's reveal action in the page
- **THEN** stdout prints `plan.board.md:22`

### Requirement: Clean shutdown
On SIGINT or SIGTERM the server SHALL close connections and the watcher and exit with code 0.

#### Scenario: Ctrl-C exits cleanly
- **GIVEN** a running `boardy view`
- **WHEN** it receives SIGINT
- **THEN** it exits with code 0 within 2 seconds

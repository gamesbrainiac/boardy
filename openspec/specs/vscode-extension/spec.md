# vscode-extension Specification

## Purpose

Defines how Boardy integrates with VS Code-compatible editors so developers can watch a `.board.md` board live beside its source. The integration provides a read-only preview, editor navigation, diagnostics, and a status summary.

## Requirements

### Requirement: Extension activation
The extension SHALL activate when a markdown document is opened or when the workspace contains a `**/*.board.md` file. It SHALL NOT activate otherwise. It SHALL run in VS Code `^1.90` and in Open VSX-based editors without code changes.

#### Scenario: Activates for a board workspace
- **GIVEN** a workspace containing `plan.board.md`
- **WHEN** the workspace is opened
- **THEN** the Boardy extension is active

#### Scenario: Board-only features ignore plain markdown
- **GIVEN** an open file `README.md` that is not a board
- **WHEN** the extension is active
- **THEN** no Boardy status bar item is shown and no Boardy diagnostics are reported for it

### Requirement: Open board preview
The extension SHALL provide the commands "Boardy: Open Board Preview" (in the active editor group) and "Boardy: Open Preview to the Side". When the active editor is a `*.board.md` file, it SHALL also provide an editor-title button that opens the preview to the side. Running either command with no board active SHALL show an informational message and open nothing.

#### Scenario: Open preview to the side
- **GIVEN** `plan.board.md` is the active editor
- **WHEN** the user runs "Boardy: Open Preview to the Side"
- **THEN** a webview titled "Board: plan" opens in the editor group beside the source
- **AND** it renders the board parsed from the current document text

#### Scenario: Command without an active board
- **GIVEN** the active editor is `notes.md`
- **WHEN** the user runs "Boardy: Open Board Preview"
- **THEN** an information message says a `.board.md` file must be active and no preview opens

### Requirement: Automatic preview opening
The setting `boardy.preview.openAutomatically` (default `false`) SHALL, when `true`, open the preview to the side the first time a `*.board.md` editor becomes active in the session.

#### Scenario: Auto-open enabled
- **GIVEN** `boardy.preview.openAutomatically` is `true`
- **WHEN** the user opens `plan.board.md`
- **THEN** a board preview opens to the side without a command

#### Scenario: Auto-open disabled by default
- **GIVEN** default settings
- **WHEN** the user opens `plan.board.md`
- **THEN** no preview opens

### Requirement: Preview follows the active board
A single preview SHALL track the most recently active `*.board.md` editor. When the user focuses a different board editor, the preview SHALL switch to that board. Focusing a non-board editor SHALL leave the preview showing the last board.

#### Scenario: Switch between boards
- **GIVEN** an open preview showing `a.board.md`
- **WHEN** the user focuses an editor for `b.board.md`
- **THEN** the preview shows the board from `b.board.md` and its title becomes "Board: b"

#### Scenario: Focusing a non-board file
- **GIVEN** an open preview showing `a.board.md`
- **WHEN** the user focuses `README.md`
- **THEN** the preview continues to show `a.board.md`

### Requirement: Live update from editor changes
The preview SHALL re-render from the in-memory document text, including unsaved edits, within 100 ms (debounced) after the last change. A burst of changes SHALL coalesce into one update.

#### Scenario: Unsaved edit updates preview
- **GIVEN** an open preview for `plan.board.md`
- **WHEN** the user changes `status: ready` to `status: doing` for T-002 without saving
- **THEN** within 300 ms the preview's model shows T-002 in column `doing`

#### Scenario: Rapid typing is debounced
- **GIVEN** an open preview
- **WHEN** 20 edits are made 10 ms apart
- **THEN** the preview receives at most 2 update messages for the burst

### Requirement: Live update from disk changes
When a previewed board file changes on disk and the file has no unsaved edits in the editor (for example, when an agent writes it through the `boardy` CLI), the preview SHALL re-render from the new on-disk contents. A previewed board whose file is deleted SHALL show a "file deleted" state.

#### Scenario: Agent writes the file
- **GIVEN** an open preview for `plan.board.md` with no unsaved edits
- **WHEN** an external process rewrites the file assigning agent `backend-1` to T-003
- **THEN** the preview's model shows T-003 claimed by `backend-1`

#### Scenario: Board file deleted
- **GIVEN** an open preview for `plan.board.md`
- **WHEN** the file is deleted on disk
- **THEN** the preview shows a "file deleted" message instead of the board

### Requirement: Reveal task in editor
When the renderer emits a `boardy-reveal` event for a task, the extension SHALL open (or focus) the source document and select that task's heading line, scrolling it into view.

#### Scenario: Card activation reveals heading
- **GIVEN** an open preview for `plan.board.md` where T-007's heading is on line 42
- **WHEN** the preview posts a reveal message for T-007
- **THEN** the source editor is focused with the cursor on line 42 and the line is visible

#### Scenario: Reveal for unknown task ignored
- **GIVEN** an open preview
- **WHEN** the preview posts a reveal message for T-999, which no longer exists
- **THEN** no editor selection changes and no error is shown

### Requirement: Problems panel diagnostics
For every open `*.board.md` document, the extension SHALL publish `@boardy/core` validation diagnostics to the Problems panel, with matching severity, range (line and column), message, source "boardy", and a code linking to that code's section in `docs/diagnostics.md`. Diagnostics SHALL update with the same debounce as the preview and SHALL be cleared when the document closes.

#### Scenario: Error shown in Problems
- **GIVEN** `plan.board.md` contains a task with `status: blocked` on line 14 and no `blocked` column
- **WHEN** the document is opened
- **THEN** the Problems panel shows an error with code BD021 on line 14 with source "boardy"

#### Scenario: Diagnostics cleared after fix
- **GIVEN** a document showing a BD021 error
- **WHEN** the user corrects the status to a valid column id
- **THEN** the BD021 diagnostic disappears

#### Scenario: Diagnostics cleared on close
- **GIVEN** a document with diagnostics in the Problems panel
- **WHEN** the document is closed
- **THEN** its Boardy diagnostics are removed

### Requirement: Status bar summary
While a `*.board.md` editor is active, the extension SHALL show a status bar item with the active, ready, and stale task counts, computed from derived states at the current time (for example `3 active · 5 ready · 1 stale`). Clicking the item SHALL open the preview to the side. The item SHALL be hidden when no board editor is active.

#### Scenario: Counts reflect derived states
- **GIVEN** a board with 3 claimed tasks, 5 ready tasks, and 1 task with an expired lease
- **WHEN** it is the active editor
- **THEN** the status bar item text contains "3 active · 5 ready · 1 stale"

#### Scenario: Hidden for non-board editors
- **GIVEN** the status bar item is visible for `plan.board.md`
- **WHEN** the user focuses `README.md`
- **THEN** the item is hidden

### Requirement: Theme integration
The preview SHALL render with the active VS Code color theme. When the theme changes, it SHALL restyle without reloading or losing scroll position.

#### Scenario: Theme switch restyles preview
- **GIVEN** an open preview under a light theme
- **WHEN** the user switches to a dark theme
- **THEN** the preview webview is not recreated and receives the theme change

### Requirement: Webview security
The preview webview SHALL use a Content Security Policy of `default-src 'none'`, with scripts allowed only by a per-load nonce, styles only from the webview resource origin, and no `connect-src`. `localResourceRoots` SHALL be limited to the extension's bundled media directory, and command URIs SHALL be disabled. Board content SHALL never be executed as script.

#### Scenario: CSP applied
- **WHEN** a preview is opened
- **THEN** its HTML contains a CSP meta tag with `default-src 'none'`, a script nonce, and no `connect-src` directive
- **AND** the webview options disable command URIs and restrict local resource roots to the media directory

#### Scenario: Board content is sent only as data
- **GIVEN** a task title containing `<script>alert(1)</script>`
- **WHEN** the preview is opened and updated
- **THEN** the webview HTML contains no board content
- **AND** the board text reaches the webview only inside an `update` message payload

### Requirement: Packaged extension
The build SHALL produce a single `.vsix` containing the bundled extension, the renderer IIFE bundle, and no `node_modules`. Its total size SHALL be no more than 1 MB.

#### Scenario: VSIX contents
- **WHEN** the package build runs
- **THEN** a `.vsix` is produced that is no larger than 1 MB, contains `dist/extension.js` and `media/boardy-renderer.iife.js`, and contains no `node_modules` directory

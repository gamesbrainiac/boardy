# jetbrains-plugin Specification

## Purpose

Lets JetBrains IDE users open `.board.md` files as a live, read-only kanban board next to the markdown source, using the shared Boardy renderer, so they can see agent progress without leaving the IDE.

## Requirements

### Requirement: Board file type
The plugin SHALL register a file type for names ending in `.board.md`, with a Boardy icon. The file type SHALL take precedence over plain Markdown for those files, and the plugin SHALL keep markdown syntax highlighting in the text editor when the Markdown plugin is installed.

#### Scenario: Board file recognised
- **GIVEN** a project containing `plan.board.md` and `README.md`
- **WHEN** the IDE resolves their file types
- **THEN** `plan.board.md` has the Boardy file type and `README.md` does not

#### Scenario: Markdown highlighting retained
- **GIVEN** the Markdown plugin is installed and a project contains `plan.board.md`
- **WHEN** `plan.board.md` is opened in the text editor
- **THEN** its PSI language is Markdown

### Requirement: Split editor with preview
Opening a `.board.md` file SHALL show a split editor with the text editor and a board preview. The user SHALL be able to switch between editor-only, split, and preview-only layouts. The default layout SHALL be split.

#### Scenario: Board opens in split layout
- **WHEN** a user opens `plan.board.md`
- **THEN** the editor shows the text editor and the board preview side by side

#### Scenario: Layout toggle
- **GIVEN** an open board in split layout
- **WHEN** the user selects the preview-only layout
- **THEN** only the board preview is visible

### Requirement: Preview renders the shared renderer bundle
The preview SHALL load the renderer bundle packaged in the plugin's resources and pass the current document text to it. It SHALL NOT load renderer code from any other location.

#### Scenario: Initial render
- **GIVEN** `plan.board.md` contains three tasks
- **WHEN** the preview finishes loading
- **THEN** the renderer receives the full document text exactly once for the initial render

### Requirement: Live updates
The preview SHALL re-render within 300ms after the document changes. This SHALL apply to unsaved edits in the editor and to changes written to disk by external processes such as agents or the `boardy` CLI. Bursts of changes SHALL be debounced so the renderer receives only the latest text.

#### Scenario: Unsaved edit updates preview
- **GIVEN** an open board
- **WHEN** the user changes a task's `status:` line without saving
- **THEN** the renderer receives the updated text within 300ms

#### Scenario: External write updates preview
- **GIVEN** an open board
- **WHEN** another process writes a new version of the file to disk
- **THEN** the renderer receives the new file content within 300ms of the IDE detecting the change

#### Scenario: Burst of edits debounced
- **GIVEN** an open board
- **WHEN** ten edits happen within 50ms
- **THEN** the renderer receives one update containing the final text

### Requirement: Reveal task in source
When the renderer emits a reveal event for a task with a source line, the plugin SHALL move the text editor caret to that line and scroll it into view. If the editor is hidden in preview-only layout, it SHALL switch to split layout first. Bridge messages that do not match the reveal message shape SHALL be ignored.

#### Scenario: Click task reveals line
- **GIVEN** task T-003's heading is on line 42
- **WHEN** the renderer emits a reveal event for line 42
- **THEN** the text editor caret is on line 42 and the line is visible

#### Scenario: Malformed bridge message ignored
- **WHEN** the renderer bridge receives `{"type":"eval","code":"..."}`
- **THEN** the message is ignored, the caret does not move, and a debug log entry is written

### Requirement: Theme integration
The preview SHALL use colours derived from the current IDE look-and-feel (editor background, foreground, and accent). It SHALL update them without reloading when the user switches themes.

#### Scenario: Theme switch
- **GIVEN** an open board preview in a light theme
- **WHEN** the user switches the IDE to a dark theme
- **THEN** the renderer receives the dark theme's colour variables and the board stays open with its state intact

### Requirement: No network access
The preview SHALL NOT load or request any resource outside the plugin's bundled resources. Any other request SHALL be blocked.

#### Scenario: External request blocked
- **WHEN** content in the preview attempts to load `https://example.com/x.js`
- **THEN** the request is cancelled and never reaches the network

### Requirement: Fallback without JCEF
When JCEF is not supported in the running IDE, opening a `.board.md` file SHALL show the text editor only, with an editor notification explaining that the board preview requires JCEF.

#### Scenario: JCEF unsupported
- **GIVEN** an IDE runtime where JCEF is unsupported
- **WHEN** a user opens `plan.board.md`
- **THEN** the text editor opens with a notification saying the board preview is unavailable

### Requirement: Platform compatibility
The plugin SHALL install and run on all IntelliJ Platform-based IDEs from version 2024.2 onwards. It SHALL depend only on the core platform module, and treat the Markdown plugin as an optional dependency. It SHALL use no deprecated or scheduled-for-removal platform or bundled-library APIs, and `verifyPlugin` SHALL fail if any appear.

#### Scenario: Plugin Verifier passes
- **WHEN** the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
- **THEN** it reports no compatibility problems

#### Scenario: No deprecated API usage
- **WHEN** the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
- **THEN** its `deprecated-usages.txt` report is empty for both IDEs

#### Scenario: Deprecated usage fails verification
- **GIVEN** the verifier is configured with failure levels including `DEPRECATED_API_USAGES` and `SCHEDULED_FOR_REMOVAL_API_USAGES`
- **WHEN** a plugin build that calls `JBCefJSQuery.create(JBCefBrowser)` is verified
- **THEN** `verifyPlugin` fails

### Requirement: Gradle build hygiene
The plugin's Gradle build SHALL emit no deprecation problems, so that it stays buildable on the next major Gradle version.

#### Scenario: No Gradle deprecations
- **WHEN** `./gradlew buildPlugin` runs
- **THEN** the Gradle problems report contains no entries in the `Deprecation` category

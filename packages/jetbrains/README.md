# Boardy for JetBrains IDEs

A JetBrains plugin that opens `*.board.md` files as a live, read-only kanban board. The editor is split: the markdown source is on one side and the rendered board is on the other.

## What it does

- **Split editor.** Opening a `*.board.md` file shows the text editor and a board preview side by side. Use the editor toolbar to switch between editor-only, split and preview-only layouts. The default is split.
- **Live preview.** The preview re-renders from the editor buffer, so unsaved edits appear within about 300 ms. Changes written to disk by agents or the `boardy` CLI also appear.
- **Theme sync.** Preview colours follow the IDE look and feel and update when you switch themes.
- **Click to reveal.** Clicking a task in the preview moves the editor caret to that task's source line.
- **Fallback.** If JCEF is unavailable in the running IDE, the file opens in the plain text editor with a notification explaining that the preview needs JCEF.

The board is drawn by the shared `@boardy/renderer` bundle, the same one the VS Code host uses, so both hosts produce the same board. The plugin does not parse boards itself.

## Supported IDEs

- IntelliJ Platform 2024.2 and later (`sinceBuild = 242`). The plugin needs only the core platform module. The Markdown plugin is optional and only affects syntax highlighting.
- Verified with the Plugin Verifier against IntelliJ IDEA Community 2024.2 and IntelliJ IDEA Ultimate 2025.3. Ultimate is the latest release because Community stopped publishing at 2025.3.

## Building

Requirements:

- JDK 21 is the target toolchain. You do not need to install it yourself: `settings.gradle.kts` applies the foojay toolchain resolver, which downloads JDK 21 on first build. A local JDK 17 is enough to run Gradle. The first build needs network access for that download and for the IntelliJ Platform dependencies.
- pnpm, with the workspace dependencies installed (`pnpm install` from the repo root).

Build the renderer bundle first. The Gradle build copies it into the plugin resources and fails with a clear message if it is missing:

```sh
pnpm --filter @boardy/renderer build
pnpm --filter boardy-jetbrains build
```

The second command runs `./gradlew buildPlugin`, which produces the plugin archive under `packages/jetbrains/build/distributions/`. The copied renderer files under `src/main/resources/boardy/` are gitignored build inputs, so do not commit them.

Other commands, run from `packages/jetbrains/` or with `pnpm --filter boardy-jetbrains <script>`:

| Command                                        | What it does                                                                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter boardy-jetbrains test`          | Runs `./gradlew test`: the Cucumber scenarios and the JCEF unit tests. Headless.                                             |
| `pnpm --filter boardy-jetbrains verify-plugin` | Runs `./gradlew verifyPlugin`: the JetBrains Plugin Verifier against 2024.2 and 2025.3. It downloads both IDEs on first run. |
| `./gradlew runIde`                             | Starts a sandbox IDE with the plugin installed. This needs a desktop session. See [SMOKE.md](SMOKE.md).                      |

## Tests

- Cucumber-JVM runs the `.feature` files in the repo-root `features/jetbrains-plugin/` directory. The root location lets the traceability checker see them. Set `CUCUMBER_FEATURES` (or `-Dcucumber.features`) to run other feature files.
- Scenarios use `BasePlatformTestCase` light fixtures. A `FakeBoardBrowser` replaces the real browser and records the calls the plugin makes, such as `load`, `update`, `setTheme` and reveal callbacks. A test service override replaces `JcefSupport` to simulate an IDE without JCEF.
- No JCEF runs during tests, so they need no display. Pixel-level rendering is not tested here. The renderer's own end-to-end tests cover that.
- Plain JUnit tests cover the helpers that do not depend on the IDE: the page script builder, the URL policy and the reveal message parser.

## Security model

- **Origin.** The page is served from `https://boardy.invalid/` out of memory. Only the bundled `index.html`, `boardy-renderer.iife.js` and `boardy-renderer.css` are served. The `.invalid` TLD can never resolve, so even a bypass of the request handler cannot reach a real host.
- **Blocked requests.** A request handler cancels every navigation and resource request whose URL is not in that origin and whitelist. Chromium's default network handling is disabled, and OS protocol execution is refused. Content in the preview cannot load external scripts, styles or images.
- **Strict reveal messages.** The only message the page may send to the host is `{"type":"boardy/reveal","taskId":"<string>","line":<integer >= 1>,"uri"?:"<string>"}`. The parser accepts strict JSON only. It rejects payloads over 8 KiB, unknown or duplicate keys, nulls, comments, trailing data and non-integer line numbers. Anything rejected is ignored and logged at debug level.

## Architecture

```
src/main/kotlin/dev/boardy/
  BoardyFileType.kt, BoardEditorProvider.kt   file type and editor (split / preview toggle)
  BoardPreviewFileEditor.kt                   preview pane, document listener, 100 ms debounce
  BoardBrowser.kt                             browser interface: load, update, setTheme, onReveal
  BoardReveal.kt, ThemeVars.kt                reveal navigation; IDE colours to renderer CSS variables
  JcefSupport.kt, JcefUnavailableNotificationProvider.kt   JCEF check and fallback notice
  jcef/JcefBoardBrowser.kt                    JCEF implementation of BoardBrowser
  jcef/BoardPage.kt, BoardJs.kt               page loading and JavaScript builder
  jcef/BoardRequestHandler.kt, BoardUrlPolicy.kt   origin mapping and request cancellation
  jcef/RevealBridge.kt, RevealMessageParser.kt     JS bridge and strict message parser
```

Text flows one way, from the editor document to the renderer through `window.boardy.update(text)`. Reveal events flow back through the JS bridge.

## Manual verification

Headless tests cannot check the real JCEF preview. Follow [SMOKE.md](SMOKE.md) to check it in `runIde`.

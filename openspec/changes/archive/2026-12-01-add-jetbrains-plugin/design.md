# Design

## Context

The renderer (`add-renderer`) is a framework-agnostic web component, also shipped as an IIFE bundle that exposes `window.boardy.update(text)` and emits `boardy-reveal` events. The JetBrains plugin is a thin host around it. It doesn't need a Kotlin parser, because `@boardy/core` runs inside the bundle. See proposal.md.

## Goals / Non-Goals

**Goals:**
- Behave the same as the VS Code host, so the same bundle produces the same board.
- Live updates from both editor buffers and external agent writes.
- Run headless in CI, without a display or JCEF.

**Non-Goals:**
- Native Swing rendering of boards.
- Diagnostics in the text editor (a later change).

## Decisions

- **Build: IntelliJ Platform Gradle Plugin 2.x, Kotlin, JDK 21 toolchain.** 2024.2+ requires JDK 21. `settings.gradle.kts` applies `org.gradle.toolchains.foojay-resolver-convention`, so Gradle auto-provisions JDK 21 even on JDK 17 machines. The Gradle wrapper is committed, and so is a `gradle/libs.versions.toml` with exact versions (consistent with the pin-check guardrail). *Alternative:* targeting 2023.x on JDK 17. Rejected, because it adds maintenance for older platform APIs.
- **pnpm integration.** `packages/jetbrains/package.json` scripts (`build`, `test`, `verify-plugin`) wrap `./gradlew`. Turbo declares inputs (`src/**`, `*.kts`, `gradle/**`, and the renderer's `dist/boardy-renderer.iife.js`) so builds are cached. The Gradle task `copyRendererBundle` copies the renderer IIFE into `src/main/resources/boardy/` (gitignored), and `processResources` depends on it. The build fails with a clear message if the bundle is missing.
- **Editor: `TextEditorWithPreview`.** A `FileEditorProvider` (policy `HIDE_DEFAULT_EDITOR`) for the Boardy file type composes `TextEditor` with `BoardPreviewFileEditor`. That gives the editor/split/preview toggle in the same style as Markdown for free. The file type is a `LanguageFileType` subclass matching `*.board.md`, and reuses the Markdown language for highlighting when that plugin is present.
- **Browser abstraction.** A `BoardBrowser` interface (`load()`, `update(text)`, `setTheme(vars)`, `onReveal(cb)`) is implemented by `JcefBoardBrowser`. Tests use `FakeBoardBrowser`, which records calls. That lets every spec scenario except actual pixels run headless.
- **Page loading.** The page is served from an in-memory `CefResourceHandler` scheme `https://boardy.invalid/`, which maps to bundled resources only. A `CefRequestHandler` cancels every other URL, which satisfies the no-network requirement and stays independent of OS file paths. The HTML page sets a strict CSP (`default-src boardy:`).
- **Updates.** A `DocumentListener` on the editor document (covering both unsaved edits and VFS reloads, since the IDE reloads external changes into the document) feeds a 100ms `Alarm`-based debouncer. The debouncer calls `executeJavaScript("window.boardy.update(<json-escaped text>)")`. Updates sent before page load are queued, and only the latest is kept.
- **Reveal bridge.** `JBCefJSQuery` receives JSON. Kotlin parses it with a strict shape: `{type:"boardy/reveal", taskId:string, line:int>=1, uri?:string}` (the renderer's reveal message, relayed by a small injected listener for the `boardy-reveal` event). Anything else is dropped and logged at debug level. A valid message navigates with `OpenFileDescriptor` and switches the layout to split if it's preview-only.
- **Theme.** `ThemeVars.fromLaf()` maps `EditorColorsManager` and `JBUI.CurrentTheme` colours to the renderer's CSS variables (the public token set from `add-renderer`: `--boardy-bg`, `--boardy-fg`, `--boardy-muted`, `--boardy-accent`, `--boardy-border`, `--boardy-font-family`, `--boardy-font-size`). These are re-sent on `LafManagerListener.lookAndFeelChanged`.
- **Fallback.** If `JBCefApp.isSupported()` is false, the provider returns a plain `TextEditor`, and an `EditorNotificationProvider` shows the explanation.
- **Test layers.** Cucumber-JVM runs the `.feature` files in repo-root `features/jetbrains-plugin/`, so the traceability checker sees them. Step definitions use `BasePlatformTestCase` light fixtures with `FakeBoardBrowser` (injected via a test service override). The no-network scenario is unit-tested against the request handler's URL policy. The Plugin Verifier runs as the `verify-plugin` script and in CI. Actual rendering is covered by renderer e2e tests, not here.

## Risks / Trade-offs

- [Gradle/IntelliJ builds are slow (minutes) and would bloat `pnpm verify`] → Turbo caching by inputs. The Plugin Verifier runs in CI only, not in the local pre-commit hook.
- [JCEF behaviour differs across OSes and remote dev / Gateway] → Fallback notification. JCEF details stay behind `BoardBrowser`.
- [foojay provisioning needs network on first build] → Documented in `packages/jetbrains/README.md`. Contributors with a local JDK 21 skip the download.
- [Large boards make `executeJavaScript` payloads big] → Acceptable for the MVP. Boards are typically under 1MB, and debouncing limits frequency.

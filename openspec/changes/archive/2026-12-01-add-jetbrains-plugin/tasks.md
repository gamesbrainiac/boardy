# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`. Cross-change deps use `<change>#N.M`.

## 1. Scaffold and build

- [x] 1.1 [model:haiku] [after:bootstrap-dev-workflow#1.1] Scaffold `packages/jetbrains`: Gradle wrapper, `settings.gradle.kts` with foojay toolchain resolver, `build.gradle.kts` (IntelliJ Platform Gradle Plugin 2.x, Kotlin, JDK 21 toolchain, platform 2024.2, sinceBuild 242), `gradle/libs.versions.toml` with exact versions, `plugin.xml` (depends on platform, optional markdown), and `package.json` scripts wrapping `./gradlew build test verifyPlugin` with turbo inputs; verify: `pnpm --filter boardy-jetbrains build` produces a plugin zip on a JDK 17 machine
- [x] 1.2 [model:sonnet] [after:1.1,add-renderer#4.1] Add the `copyRendererBundle` Gradle task (renderer `dist/boardy-renderer.iife.js` → resources, gitignored, with a clear failure if missing) and an `index.html` with strict CSP; verify: the built plugin zip contains `boardy/boardy-renderer.iife.js` and the build fails with the documented message when the bundle is absent
- [x] 1.3 [model:sonnet] [after:1.1,bootstrap-dev-workflow#2.1] Wire Cucumber-JVM to read `features/jetbrains-plugin/*.feature` from the repo root, with `BasePlatformTestCase`-backed step definitions and a `FakeBoardBrowser` test service. Gherkin first: "Board file recognised", implemented by registering the Boardy file type and icon; verify: `pnpm --filter boardy-jetbrains test` runs the scenario green and `pnpm trace` sees the feature

## 2. Editor and preview

- [x] 2.1 [model:sonnet] [after:1.3] Implement the `FileEditorProvider` composing `TextEditorWithPreview` (default split) with `BoardPreviewFileEditor` over the `BoardBrowser` interface. Gherkin first: "Board opens in split layout", "Layout toggle", "Markdown highlighting retained" (Boardy file type keeps the Markdown language via an optional `org.intellij.plugins.markdown` dependency config); verify: scenarios pass
- [x] 2.2 [model:opus] [after:1.2,2.1] Implement `JcefBoardBrowser`: a resource handler for `https://boardy.invalid/` (JCEF does not allow plugins to register custom schemes; `.invalid` is reserved by RFC 2606 and never resolves), a `CefRequestHandler` that cancels non-plugin URLs, a page-load queue, and `update`/`setTheme` via `executeJavaScript`. Gherkin first: "Initial render", "External request blocked" (URL policy unit-level); verify: scenarios pass and a manual `runIde` smoke shows a rendered board
- [x] 2.3 [model:sonnet] [after:2.1] Implement live updates: a `DocumentListener` with a 100ms `Alarm` debouncer that sends the latest text. Gherkin first: "Unsaved edit updates preview", "External write updates preview", "Burst of edits debounced"; verify: scenarios pass
- [x] 2.4 [model:opus] [after:2.2] Implement the reveal bridge: `JBCefJSQuery` plus a strict `{type:"boardy/reveal",taskId,line}` parser, caret navigation, and a switch to split layout from preview-only. Gherkin first: "Click task reveals line", "Malformed bridge message ignored"; verify: scenarios pass

## 3. Theme, fallback and compatibility

- [x] 3.1 [model:sonnet] [after:2.2] Implement `ThemeVars.fromLaf()` mapping to the renderer's CSS variables (per the renderer's theming contract), re-sent on `LafManagerListener`. Gherkin first: "Theme switch"; verify: the scenario passes
- [x] 3.2 [model:sonnet] [after:2.1] Implement the JCEF-unsupported fallback (plain `TextEditor` plus an `EditorNotificationProvider`), with JCEF support injectable for tests. Gherkin first: "JCEF unsupported"; verify: the scenario passes
- [x] 3.3 [model:haiku] [after:2.4,3.1,3.2] Configure `verifyPlugin` against IC 2024.2 and the latest release, and add a JetBrains job to `.github/workflows/ci.yml` (SHA-pinned actions, Gradle cache). Gherkin "Plugin Verifier passes" runs as a CI-tagged scenario; verify: `pnpm --filter boardy-jetbrains verify-plugin` reports no problems and `pnpm pin-check` passes
- [x] 3.4 [model:haiku] [after:3.3] Write `packages/jetbrains/README.md` (JDK 21 via foojay auto-provisioning, build/run/test commands, `runIde`, architecture sketch); verify: the documented commands run as written

## Workflow follow-up

- Run `pnpm trace --strict --change add-jetbrains-plugin`, then archive the change.

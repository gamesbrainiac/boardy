# Design

## Context

The renderer (`@boardy/renderer`) ships an IIFE bundle that exposes `window.boardy.update(text | model)` and emits a `boardy-reveal` DOM event when a card is activated. `@boardy/core` runs unchanged in the Node extension host. Agents typically rewrite board files through the `boardy` CLI while the user watches. See proposal.md.

## Goals / Non-Goals

**Goals:**
- Markdown-preview-like ergonomics with zero configuration.
- Activation under 200ms, and preview updates under 300ms end to end.
- The same `.vsix` works in VS Code, Cursor, Windsurf, and VSCodium.

**Non-Goals:**
- A custom editor (`CustomTextEditorProvider`). The source stays a normal markdown editor, so agents' and humans' text edits are unaffected.
- Inspecting webview DOM in e2e tests.

## Decisions

- **`WebviewPanel` preview instead of a custom editor.** A side panel mirrors the built-in markdown preview, keeps the text editor primary, and avoids save-ownership conflicts. *Alternative:* `CustomTextEditorProvider` would replace the text view, which is undesirable because the file is edited constantly as text.
- **Parse in the extension host, render in the webview.** The host parses with `@boardy/core`, computes diagnostics and derived states, and posts `{ type: 'update', text, uri, version }` to the webview, which calls `window.boardy.update(text)`. The text, not a model, crosses the bridge, so the renderer stays the single owner of view logic. The host keeps its own parse for diagnostics and the status bar. Parsing twice is cheap (<5ms).
- **Message bridge.** Host → webview messages are `update`, `deleted`, and `theme`. Webview → host messages are the renderer's `{ type: "boardy/reveal", taskId, line, uri? }` (forwarded via `acquireVsCodeApi`) and `ready`. A small `PreviewController` owns the panel, the current URI, the debounce timer (100ms trailing), and a log of the last posted messages, which tests inspect instead of the DOM.
- **Disk changes.** A `FileSystemWatcher('**/*.board.md')` triggers a re-read from disk only when the matching `TextDocument` is not dirty. If the document is open and clean, VS Code reloads it and the `onDidChangeTextDocument` path handles the update. Deletion posts `deleted`.
- **Reveal.** The host re-parses the current text to look up the task's heading line, so it is never stale. Unknown IDs are ignored silently.
- **Diagnostics.** A single `DiagnosticCollection('boardy')`. Each core diagnostic is converted to a 0-based `vscode.Range` over the reported column to the end of the line, with `code: { value: 'BD021', target: <docs URL>#bd021 }`. The docs URL base comes from the `boardy.docsBaseUrl` setting, which defaults to the repository's docs path.
- **Theming.** The renderer reads `--vscode-*` CSS variables, which VS Code injects into webviews and updates live. The host additionally forwards `onDidChangeActiveColorTheme` as a `theme` message so the renderer can switch light/dark-specific assets. The panel is never rebuilt.
- **Security.** HTML is generated from a template with a fresh nonce per load:
  ```
  default-src 'none'; img-src ${cspSource} data:; style-src ${cspSource}; script-src 'nonce-${nonce}'; font-src ${cspSource}
  ```
  `enableScripts: true`, `enableCommandUris: false`, `localResourceRoots: [media/]`, and `retainContextWhenHidden: false`. The renderer escapes all board text, and its tests own XSS coverage. The extension test asserts the CSP and options.
- **Build.** esbuild bundles `src/extension.ts` → `dist/extension.js` (CJS, `vscode` external), and the build copies `@boardy/renderer/dist/boardy-renderer.iife.js` → `media/`. `vsce package --no-dependencies` produces the `.vsix`. `engines.vscode: ^1.90`, with no proposed APIs, so the package is Open VSX compatible.
- **Activation events.** `onLanguage:markdown` and `workspaceContains:**/*.board.md`. Activation only registers commands and listeners. Parsing is lazy, triggered by the first board document.
- **Test layer.** Gherkin feature files live in `features/vscode-extension/` (tagged `@vscode-extension`). `@vscode/test-electron` downloads a pinned VS Code build and launches the extension host with a test entry that invokes Cucumber's programmatic API (`loadConfiguration` + `runCucumber`), so the steps run inside the host with real `vscode` APIs against a fixture workspace (`packages/vscode/test-fixtures/`). Assertions go through the `PreviewController`'s exported test hooks (message log, current URI) and the `vscode` API (diagnostics, status bar item via the extension's exports, editor selection). This is run via `pnpm --filter boardy-vscode bdd` (xvfb-run on Linux CI). Pure helpers (diagnostic conversion, status text, CSP builder) get Vitest unit tests.

## Risks / Trade-offs

- [Extension-host e2e tests are slow and flaky on CI] → Use a single host launch for all features, poll assertions with a timeout instead of fixed sleeps, and retry once in CI only.
- [Status bar counts depend on the clock, because stale leases expire with time] → Recompute on a 60s interval while a board is active, injecting `now` for tests.
- [Forks may lag the VS Code API version] → Pin the engine to `^1.101` (matching the e2e-tested VS Code build) and avoid proposed APIs. Smoke-test the `.vsix` in VSCodium manually before release.
- [The renderer bundle is not ready when this change starts] → Tasks depend on the renderer IIFE task. Until then, a stub bundle with the same `window.boardy` contract unblocks host-side work.

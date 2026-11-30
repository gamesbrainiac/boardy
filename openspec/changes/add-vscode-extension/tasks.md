# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`. Cross-change deps use `<change>#N.M`.

## 1. Scaffold and test harness

- [ ] 1.1 [model:haiku] [after:bootstrap-dev-workflow#1.2,add-board-format#1.1] Scaffold `packages/vscode` (`boardy-vscode`: package.json manifest with `engines.vscode ^1.90`, activation events, contributes commands/menus/setting `boardy.preview.openAutomatically`, esbuild build to `dist/extension.js`, tsconfig, vitest config) and an empty `activate`; verify: `pnpm --filter boardy-vscode build` emits `dist/extension.js`
- [ ] 1.2 [model:sonnet] [after:1.1,bootstrap-dev-workflow#2.1] Build the extension-host Gherkin harness: a `@vscode/test-electron` runner with a pinned VS Code version, a test entry calling Cucumber's programmatic API on `features/vscode-extension/`, a fixture workspace, polling assertion helpers, and the `test:e2e` script. Gherkin first: "Activates for a board workspace"; verify: `pnpm --filter boardy-vscode test:e2e` runs and the scenario passes

## 2. Preview

- [ ] 2.1 [model:sonnet] [after:1.2] Implement the `PreviewController` (WebviewPanel lifecycle, nonce CSP HTML template, webview options, message bridge with test-hook message log) using a stub renderer bundle exposing `window.boardy.update`. Gherkin first: "Open preview to the side", "Command without an active board", "CSP applied"; plus unit tests for the CSP builder; verify: scenarios and unit tests pass
- [ ] 2.2 [model:sonnet] [after:2.1] Follow the active board editor and auto-open setting. Gherkin first: "Switch between boards", "Focusing a non-board file", "Auto-open enabled", "Auto-open disabled by default"; verify: scenarios pass
- [ ] 2.3 [model:sonnet] [after:2.1] Live sync: 100ms trailing debounce on `onDidChangeTextDocument`, a FileSystemWatcher for clean/unopened files, and the deleted state. Gherkin first: "Unsaved edit updates preview", "Rapid typing is debounced", "Agent writes the file", "Board file deleted"; verify: scenarios pass
- [ ] 2.4 [model:sonnet] [after:2.1,add-board-format#2.4] Reveal-in-editor from `boardy/reveal` messages via a heading-line lookup in `@boardy/core`. Gherkin first: "Card activation reveals heading", "Reveal for unknown task ignored"; verify: scenarios pass
- [ ] 2.5 [model:haiku] [after:2.1,add-renderer#4.1] Replace the stub with the real `@boardy/renderer` IIFE bundle copied into `media/` at build time, and forward `theme` messages on `onDidChangeActiveColorTheme`. Gherkin first: "Theme switch restyles preview", "Board content is sent only as data" (assert the webview HTML contains no board text and the text arrives only in the `update` message log); verify: scenarios pass

## 3. Diagnostics and status bar

- [ ] 3.1 [model:sonnet] [after:1.2,add-board-format#3.1] Problems panel integration: core-to-vscode diagnostic conversion (severity, range, code with docs target, source "boardy"), debounced refresh, clearing on close, and the board-only guard. Gherkin first: "Error shown in Problems", "Diagnostics cleared after fix", "Diagnostics cleared on close", "Board-only features ignore plain markdown"; plus unit tests for the conversion; verify: scenarios and unit tests pass
- [ ] 3.2 [model:haiku] [after:3.1,add-board-format#3.3] Status bar item from `derive(board, now)` counts with a 60s refresh and click → open to the side; hidden for non-board editors. Gherkin first: "Counts reflect derived states", "Hidden for non-board editors"; plus a unit test for status text; verify: scenarios pass

## 4. Packaging and CI

- [ ] 4.1 [model:haiku] [after:2.5,3.2] Package with `vsce package --no-dependencies`, add a size and contents check, add `packages/vscode/README.md` (features, settings, screenshots placeholder, compatible editors), and add an xvfb e2e job to `.github/workflows/ci.yml` with SHA-pinned actions. Gherkin first: "VSIX contents"; verify: the scenario passes and `pnpm pin-check` passes

## Workflow follow-up

- Manually smoke-test the `.vsix` in Cursor or VSCodium.
- Run `pnpm trace --strict --change add-vscode-extension`, then archive the change.

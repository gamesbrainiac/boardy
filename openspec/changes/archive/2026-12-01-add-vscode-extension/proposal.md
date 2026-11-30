# Proposal

## Why

Most agent work happens inside VS Code and its forks (Cursor, Windsurf, VSCodium). To see which subagent is doing what, a developer needs a live board view next to the `.board.md` file they or their agents are editing, without leaving the editor or running a separate server.

## What Changes

- New extension package `packages/vscode` (VS Code engine `^1.101` (the oldest version the e2e suite runs against; Cucumber 13 needs Node 22 `require(esm)`), published as a `.vsix` that is compatible with Open VSX).
- A side-by-side board preview (modelled on the markdown preview) for `*.board.md`, rendered by the `@boardy/renderer` bundle inside a webview.
- Live updates on unsaved edits (debounced) and on on-disk changes made by agents.
- Card activation in the preview reveals the task's heading in the text editor.
- `@boardy/core` diagnostics surfaced in the Problems panel, each with a link to its documentation.
- A status bar summary of the active board (active / ready / stale counts).
- The preview follows the editor theme, with a strict webview Content Security Policy.

## Capabilities

### New Capabilities

- `vscode-extension`: The VS Code integration: preview lifecycle, live sync, navigation, diagnostics, status bar, theming, and webview security.

### Modified Capabilities

None.

## Impact

- New package `packages/vscode`, depending on `@boardy/core` (in the extension host) and the `@boardy/renderer` IIFE bundle (in the webview).
- New dev dependencies: `@vscode/test-electron`, `@vscode/vsce`, `esbuild`.
- CI gains a VS Code extension-host test job, run under xvfb on Linux.

## Out of scope

- Editing the board from the preview (the renderer is read-only).
- A custom text editor or language server: syntax highlighting stays markdown's.
- Publishing to the Marketplace or Open VSX (manual `.vsix` only for the MVP).
- Running `boardy` CLI commands from the command palette.
- Inspecting the webview DOM in e2e tests (covered by renderer tests).

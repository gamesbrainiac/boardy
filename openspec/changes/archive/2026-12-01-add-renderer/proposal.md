# Proposal

## Why

A `.board.md` file is readable as text, but a human supervising several agents needs a glanceable view: which agent holds which task, what is ready or blocked, which claims have gone stale, and how far the board has progressed. A single read-only renderer, embeddable in any webview and usable from any editor through a local preview, gives every host the same view with no duplicated UI code.

## What Changes

- New package `packages/renderer` (`@boardy/renderer`): a Lit web component `<boardy-board>` that renders a board from markdown text or a parsed model, using `@boardy/core` in-browser.
- Two build outputs: an ESM library for embedding, and a single self-contained IIFE bundle + CSS for IDE webviews (consumed by `add-vscode-extension` and `add-jetbrains-plugin`).
- A host protocol: a `window.boardy.update()` global, a `boardy/update` postMessage, and a `boardy-reveal` event for jump-to-source.
- UI: header summary, columns with WIP indicators, task cards, a card detail drawer, an agent roster sidebar, a diagnostics banner, and an empty state.
- Live re-derivation every 30s so stale leases surface without file changes.
- Theming via CSS custom properties, mapped from host themes (VS Code, JetBrains).
- Guardrails: no network access, CSP-compatible, sanitized content, axe accessibility checks, and a ≤ 90 KB gzipped bundle budget in `pnpm verify`.
- `boardy view [file]`: a local live-reload preview server on 127.0.0.1 for editors without a native integration.

## Capabilities

### New Capabilities

- `board-renderer`: The read-only `<boardy-board>` web component: inputs, host protocol, layout, agent roster, diagnostics display, theming, security, and accessibility.
- `live-preview`: The `boardy view` command that serves a live-updating rendered board for a file in a local browser.

### Modified Capabilities

None.

## Impact

- New package `packages/renderer`. Adds the `view` subcommand to `packages/cli` (scaffolded by `add-cli`).
- Adds Playwright, playwright-bdd, and @axe-core/playwright as dev dependencies.
- The VS Code and JetBrains changes depend on the IIFE bundle and the host protocol defined here.

## Out of scope

- Editing from the UI (drag-and-drop, reassignment, field edits).
- Activity timeline, dependency-graph view, swimlanes, and per-group progress.
- Multi-board views and remote/shared hosting of `boardy view`.

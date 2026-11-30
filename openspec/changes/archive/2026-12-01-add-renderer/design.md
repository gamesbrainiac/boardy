# Design

## Context

The renderer runs in three kinds of host: a plain browser page (`boardy view`), the VS Code webview, and the JetBrains JCEF webview. Each host has a strict CSP and gets content only by pushing text. Parsing, derivation, and validation come from `@boardy/core`, which is browser-safe (see `add-board-format` design). See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- One component and one IIFE bundle for every host, with a host-agnostic message protocol.
- Deterministic rendering under an injected `now`, so tests can use a fake clock.
- ≤ 90 KB gzipped, zero network, CSP-clean.

**Non-Goals:**
- Any write-back to the board.
- Server-side rendering.

## Decisions

- **Lit for the web component.** About 6 KB gzipped, standards-based, and its keyed `repeat` directive gives cheap updates that preserve focus. Shadow DOM isolates styles from host pages. *Alternative:* vanilla custom element. It's smaller, but would need hand-written diffing to meet the stable-update and 50ms requirements.
- **View-model layer.** `toViewModel(board, now) → { header, columns, cards, roster, diagnostics }` is a pure function and unit-tested. Lit templates only map the view model to the DOM. Agent color is `hsl(hash(id) mod 360, 55%, L)` with FNV-1a, where L is chosen per theme for contrast. Initials come from id segments split on `-`/`_`, so "backend-1" → "B1".
- **Markdown in the drawer.** A small allowlisted markdown subset (paragraphs, emphasis, code, lists, links) is rendered through Lit templates, never `innerHTML`. Raw HTML becomes text. Links are restricted to http/https/mailto and use `rel="noopener noreferrer"`. Images render as alt-text placeholders, so no request is ever made. *Alternative:* marked + DOMPurify. It costs about 30 KB and would still need the image and network rules on top.
- **Host protocol.** In the IIFE entry, `window.boardy = { update(text, opts) }` plus a `message` listener with a structural type guard. Reveal is forwarded via `acquireVsCodeApi()` when defined, else `window.parent.postMessage`, else only the DOM event. JetBrains bridges through JBCefJSQuery calling `window.boardy.update` (owned by `add-jetbrains-plugin`).
- **Clock.** An internal 30s interval runs only when `now` is unset and is cleared in `disconnectedCallback`. Tests set `now` or use Playwright's clock API.
- **Theming.** `:host` defines `--boardy-*` tokens as `var(--vscode-editor-background, <light/dark default>)` chains. JetBrains injects `--boardy-*` directly. Dark defaults come from `@media (prefers-color-scheme: dark)`.
- **Builds.** Vite library mode with two configs: ESM (`dist/index.js`; Lit and core as dependencies) and IIFE (`dist/boardy-renderer.iife.js` + `dist/boardy-renderer.css`, all inlined, no dynamic imports, no sourcemap URLs pointing to the network). `tools/size-check` gzips the IIFE + CSS and is wired into `pnpm verify`.
- **`boardy view`.** Implemented in `packages/cli/src/commands/view.ts` with `node:http` and no framework. Routes: `/` (HTML with nonce CSP), `/boardy-renderer.iife.js`, `/boardy-renderer.css`, `/events` (SSE), and `POST /reveal`. Everything else is 404, matched by exact path, never resolved from the filesystem. File watching uses `fs.watch` on the parent directory, filtered by basename. This survives editors' atomic rename-on-save and handles delete/recreate. Debounced 100ms. Opening uses `open` (macOS) / `xdg-open` / `start`, skipped with `--no-open`. The renderer bundle is copied into the CLI package at build time (no runtime dependency on resolving the renderer path).
- **Test layers.** Every `board-renderer` scenario runs as playwright-bdd Gherkin against `packages/renderer/harness/` (Vite page that loads the IIFE under the strict CSP, with fixture boards from the core corpus and the fake clock). The network-request scenario uses `page.on('request')`. The accessibility scenario uses @axe-core/playwright. The performance scenario uses `performance.now()` around `update` plus `await el.updateComplete`. `live-preview` scenarios are Gherkin that spawn the built CLI in a temp dir and drive Chromium with Playwright. Vitest unit-tests the view model, color hashing, initials, and the markdown subset.

## Risks / Trade-offs

- [The 50ms budget is flaky on CI runners] → The scenario takes the median of 5 runs and allows a 2× factor when `CI=true`. The hard budget is enforced locally on a 200-task corpus board.
- [`fs.watch` behaves differently across macOS, Linux, and Windows] → Watch the directory, compare mtime/size before pushing, and run live-preview scenarios across the CI OS matrix.
- [Playwright browsers add install weight to `pnpm verify`] → Install Chromium only, and cache it in CI.
- [The hand-rolled markdown subset diverges from CommonMark] → Acceptable for a read-only preview. Bodies are short, and an unsupported construct degrades to text.

## Addendum: watcher safety poll

`fs.watch` can drop events. For example, macOS FSEvents misses writes made while its stream is still starting, and that window is longer on a loaded machine. `boardy view` therefore also runs a cheap 1s `stat`-fingerprint poll, so every change surfaces within one second even when an event is lost. Unchanged fingerprints emit nothing, so the poll adds no extra pushes. Concurrent test runs found this; see board task T-1.

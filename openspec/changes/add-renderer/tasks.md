# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`. Cross-change deps use `<change>#N.M`.

## 1. Package scaffold and harness

- [x] 1.1 [model:haiku] [after:add-board-format#1.1] Scaffold `packages/renderer` (`@boardy/renderer`, Lit, tsconfig, vitest config with 80% line threshold, Vite ESM and IIFE configs producing `dist/index.js`, `dist/boardy-renderer.iife.js`, `dist/boardy-renderer.css`) with a placeholder `<boardy-board>`; verify: `pnpm --filter @boardy/renderer build` emits all three files
- [x] 1.2 [model:sonnet] [after:1.1] Set up playwright-bdd (Chromium only) over `features/board-renderer/`, a Vite harness page loading the IIFE under the strict CSP with fixture boards from the core corpus, a fake-clock helper, and shared steps (`Given the board fixture`, `When the board renders`, `Then the card <id> shows ...`); verify: `pnpm --filter @boardy/renderer test:bdd --dry-run` shows no undefined shared steps
- [x] 1.3 [model:haiku] [after:1.1] Add `tools/size-check` (gzip IIFE + CSS, 90 KB budget) to `pnpm verify`. Gherkin "Budget exceeded fails verify" first, using an oversized fixture file; verify: the scenario passes and the real bundle passes the check

## 2. Component core

- [x] 2.1 [model:sonnet] [after:1.2,add-board-format#3.3] Implement the `toViewModel(board, now)` pure function (header counts and progress, columns, cards, blockers, unknown-status column) with unit tests, and the `source`/`board`/`now` properties. Gherkin first: "Render from source text", "Board model takes precedence", "Progress excludes cancelled tasks"; verify: scenarios and unit tests pass
- [x] 2.2 [model:sonnet] [after:2.1] Columns and task cards UI (WIP indicator, badges, priority, group, acceptance progress, blockers) plus the agent chip (FNV-1a color, initials, model). Gherkin first: "WIP exceeded indicator", "Unknown status column", "Claimed card shows agent chip", "Blocked card lists blockers", "Agent color is deterministic", "No edit affordances"; verify: scenarios pass
- [x] 2.3 [model:sonnet] [after:2.1] Periodic re-derivation timer (30s, only without `now`, cleared on disconnect). Gherkin first: "Lease expires while idle" with Playwright clock; verify: scenario passes
- [x] 2.4 [model:sonnet] [after:2.1,add-board-format#3.1] Diagnostics banner (errors listed with line; warnings collapsed count) and empty state. Gherkin first: "Partial render with error banner", "Fatal parse error", "Empty board message"; verify: scenarios pass

## 3. Detail, roster and safety

- [x] 3.1 [model:opus] [after:2.2] Detail drawer with the safe markdown subset (Lit templates only, no innerHTML; link scheme allowlist; image placeholders), acceptance list, and log newest first. Gherkin first: "Log shown newest first", "Script in task body is inert", "javascript link not rendered", plus unit tests for the markdown subset; verify: scenarios and unit tests pass
- [x] 3.2 [model:sonnet] [after:2.2] Agent roster sidebar (registry plus referenced agents, current tasks, active/idle/stale). Gherkin first: "Roster includes unregistered agents", "Roster status reflects leases"; verify: scenarios pass
- [ ] 3.3 [model:sonnet] [after:3.1] Zero-network and CSP guardrails. Gherkin first: "Zero network requests" (request listener over the full-featured board, all drawers opened) and "Renders under strict CSP" (securitypolicyviolation listener); verify: scenarios pass

## 4. Host integration, stability and polish

- [x] 4.1 [model:sonnet] [after:2.2] IIFE host protocol: `window.boardy.update`, the `boardy/update` message guard, the `boardy-reveal` DOM event, and forwarding to `acquireVsCodeApi` or `window.parent`. Gherkin first: "Update via global function", "Update via postMessage", "Unrelated message ignored", "Reveal event emitted"; verify: scenarios pass
- [ ] 4.2 [model:sonnet] [after:3.1,4.1] Stable updates (keyed repeat; preserved scroll, drawer, and focus) and the 200-task performance check (median of 5; 2× allowance when CI=true). Gherkin first: "Open drawer survives update", "Drawer closes when task removed", "Large board update performance"; verify: scenarios pass
- [ ] 4.3 [model:sonnet] [after:2.2] Theming tokens (`--boardy-*`, light/dark defaults, `--vscode-*` fallback chains). Gherkin first: "Dark mode default", "VS Code theme mapping"; verify: scenarios pass
- [ ] 4.4 [model:sonnet] [after:3.1,3.2] Keyboard navigation (roving tabindex, arrows, Enter, Escape) and ARIA names, plus the axe audit. Gherkin first: "Keyboard navigation", "Axe audit passes" (light and dark); verify: scenarios pass
- [ ] 4.5 [model:haiku] [after:4.1,4.3] Write `packages/renderer/README.md` (embedding with ESM, IIFE + host protocol, theming tokens, CSP requirements); verify: the README's embedding snippet loads in the harness without errors

## 5. Live preview (`boardy view`)

- [x] 5.1 [model:sonnet] [after:add-cli#1.1,1.1] `view` command server: file resolution (single `*.board.md` default, exit 2 on zero/ambiguous/missing), port 4387 with free-port fallback, 127.0.0.1 bind, exact-path routes with nonce CSP, a build step that copies the renderer bundle into the CLI package, and `--no-open`/browser open. Gherkin first under `features/live-preview/`: "Serve a board file", "Ambiguous board file", "Missing file", "Port in use", "Path traversal rejected"; verify: scenarios pass
- [ ] 5.2 [model:opus] [after:5.1,4.1] Live updates: directory `fs.watch` filtered by basename, 100ms debounce, mtime/size check, SSE push, the deleted/recreated notice, and a page-side SSE client calling `window.boardy.update`. Gherkin first: "Page updates on file change", "File deleted then restored"; verify: scenarios pass on macOS locally (the CI matrix covers Linux and Windows)
- [ ] 5.3 [model:sonnet] [after:5.1,4.1] Reveal relay (`POST /reveal` → stdout `<path>:<line>`) and clean shutdown on SIGINT/SIGTERM. Gherkin first: "Reveal prints file and line", "Ctrl-C exits cleanly"; verify: scenarios pass
- [ ] 5.4 [model:haiku] [after:5.2,5.3] Document `boardy view` in the CLI README (usage, flags, exit codes, editor tips for JetBrains, Vim, and Zed); verify: the documented command runs as written against `examples/`

## Workflow follow-up

- Run `pnpm trace --strict --change add-renderer`, then archive the change.

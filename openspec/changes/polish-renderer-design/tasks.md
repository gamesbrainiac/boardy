# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Visual system

- [x] 1.1 [model:opus] [after:-] Implement the design.md visual system across the renderer (tokens, header, board, cards, lanes, roster rail, drawer sheet, timeline, graph) and the edge-to-edge host pages (`boardy view`, VS Code webview, JetBrains index.html). Iterate with dark and light screenshots of `boardy view` on the repo's own boardy.board.md at 1440px and 800px; verify: renderer test, bdd (axe included) and size-check pass, VS Code and JetBrains suites pass, `pnpm verify` passes, and the before/after screenshots are attached in the report

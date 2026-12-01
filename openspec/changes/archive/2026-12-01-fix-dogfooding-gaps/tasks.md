# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Agent registry

- [x] 1.1 [model:opus] [after:-] Core `setAgent`/`removeAgent` in `packages/core` (line-range edit using yaml source ranges; block, flow-value and flow-map forms; insert `agents:` when absent; reject `invalid-agent-id` and `unsupported-yaml`; re-parse check). Gherkin first: "Add agent to block-style registry", "Add agent when no registry exists", "Remove agent", "Invalid agent id rejected by mutation"; plus unit tests for comments and CRLF, and a property test that lines outside `agents` stay unchanged; verify: scenarios and property test pass
- [x] 1.2 [model:sonnet] [after:1.1] `boardy agent add|remove|list` command (transaction, exit codes 2/3, `--force`, JSON output and schema). Gherkin first: "Register an ad-hoc agent", "Remove referenced agent refused", "List agents as JSON"; verify: scenarios pass

## 2. Task id prefix

- [x] 2.1 [model:haiku] [after:-] `boardy add --prefix` with validation, falling back to the board's `id_prefix`. Gherkin first: "Add with explicit prefix", "Add uses board id_prefix", "Invalid prefix rejected" (keeping the existing add scenarios green); verify: scenarios pass
- [x] 2.2 [model:haiku] [after:1.1] `board:sync` writes `id_prefix: OPS` and registers `orchestrator` on boards it creates (add-only: existing boards untouched). Unit tests first; verify: tests pass, and a fresh sync into a temp dir yields a board where `boardy add` prints `OPS-1` and an orchestrator claim validates without BD110

## 3. Literal fidelity

- [x] 3.1 [model:sonnet] [after:-] `tools/trace` literal extraction and matching (`--literals` and `--literals=report`), waivers, drift warnings for id/code/hex classes. Gherkin first: "Missing spec literal fails", "Drift is reported as a warning", "Waiver accepted", "Waiver without reason rejected"; plus unit tests for the extractor; verify: scenarios pass and `pnpm trace --literals=report` prints a per-capability miss count for this repo
- [x] 3.2 [model:sonnet] [after:3.1] Audit and fix `features/board-format`, `board-validation` and `board-concurrency` against the report (fix the Gherkin to use spec literals; waive only with a reason); verify: `pnpm trace --literals` reports 0 misses for those capabilities and their runners stay green
- [x] 3.3 [model:sonnet] [after:3.1] Audit and fix `features/cli` and `dev-workflow` the same way; verify: 0 misses for those capabilities, scenarios green
- [x] 3.4 [model:sonnet] [after:3.1] Audit and fix `features/board-renderer` and `live-preview` the same way; verify: 0 misses, renderer bdd green
- [x] 3.5 [model:sonnet] [after:3.1] Audit and fix `features/vscode-extension` and `jetbrains-plugin` the same way; verify: 0 misses, both IDE runners green
- [x] 3.7 [model:sonnet] [after:3.1] Add `tools/fixture-check` (every `*.board.md` under features/, packages/*/test-fixtures/, packages/*/corpus/ and examples/ validates with zero errors unless it is named `*.invalid.board.md`) as a verify step. Gherkin first: "Invalid unmarked fixture fails verification", "Intentionally invalid fixture allowed"; then fix or rename every currently failing fixture, starting with packages/vscode/test-fixtures/*.board.md (tasks use `column:`, which must be `status:`). In vscode-extension, replace the false `status: ready`/`status: doing` waivers in preview-live-sync.feature with real `status:` steps (add a `ready` column to the fixture), update the packaging scenario to the corrected spec (`media/boardy-renderer.iife.js`) and drop its waiver; verify: `pnpm fixture-check` passes, vscode bdd green, and `pnpm trace --literals=report` shows no vscode waivers except the diagnostics `plan.board.md` one
- [x] 3.6 [model:haiku] [after:3.2,3.3,3.4,3.5,3.7] Switch the verify trace step to enforcing `--literals` and document literals and waivers in CONTRIBUTING.md; verify: `pnpm verify` passes

## 4. Docs

- [x] 4.1 [model:haiku] [after:1.2,2.1] Update `docs/cli.md` (agent command, `--prefix`), `docs/agents.md` (register yourself with `boardy agent add` before claiming) and `docs/format.md` (registry editing guarantees); verify: the cli doc test passes and the documented commands run against a temp board

## Workflow follow-up

- Run `pnpm trace --strict --literals --change fix-dogfooding-gaps --results`, then archive.

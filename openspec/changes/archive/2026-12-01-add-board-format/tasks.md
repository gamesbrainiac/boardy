# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`. Cross-change deps use `<change>#N.M`.

## 1. Package scaffold

- [x] 1.1 [model:haiku] [after:bootstrap-dev-workflow#1.3,bootstrap-dev-workflow#2.1] Scaffold `packages/core` (`@boardy/core`, ESM, tsconfig extending base, vitest config with 90/85 thresholds, `src/index.ts`) and `features/step_definitions/board-format/` and `board-validation/` folders; verify: `pnpm --filter @boardy/core build test` exits 0
- [x] 1.2 [model:sonnet] [after:1.1] Create the conformance corpus skeleton (`packages/core/corpus/`: minimal, full-featured, CRLF, no-final-newline, code-fence, html-block boards) and shared Gherkin steps (`Given a board:` docstring, `When it is parsed/validated/derived at <time>`, `Then diagnostic <code> at line <n>`); verify: `pnpm gherkin --dry-run --tags "@board-format or @board-validation"` shows no undefined shared steps

## 2. Parsing

- [x] 2.1 [model:opus] [after:1.2] Implement the line-based CST (line array with terminators, fence tracking, span model), frontmatter extraction, and version check, plus `serialize`. Gherkin first: "Minimal valid board", "Missing frontmatter", "Unsupported major version", "Round-trip preserves bytes", plus a fast-check round-trip property test; verify: those scenarios and the property test pass
- [x] 2.2 [model:sonnet] [after:2.1] Frontmatter model: title, lease duration parsing, id_prefix, unknown and `x-` keys. Gherkin first: "Unknown frontmatter key preserved", "Extension key not warned", "Malformed frontmatter YAML" (BD003, already emitted by 2.1), plus BD043 coverage; verify: scenarios pass
- [x] 2.3 [model:sonnet] [after:2.2] Columns (custom, defaults, kinds, wip) and the agent registry. Gherkin first: "Custom columns", "Default columns", "Invalid column kind", "Invalid column id", "Duplicate column id", "Agent registry parsed"; verify: scenarios pass
- [x] 2.4 [model:sonnet] [after:2.1] Task headings and field block (ID regex, task extent, `##` sections ignored, field parsing, list splitting). Gherkin first: "Task parsed from heading", "Level-3 heading without an ID", "Section headings ignored", "Full field block", "Missing status"; verify: scenarios pass
- [x] 2.5 [model:sonnet] [after:2.4] Acceptance and Log sections. Gherkin first: "Acceptance progress", "Log entries parsed", "Malformed log entry"; verify: scenarios pass

## 3. Semantics and validation

- [x] 3.1 [model:sonnet] [after:2.3,2.4] Diagnostics registry (`src/diagnostics.ts`), diagnostic shape, partial parsing, status and field value checks (BD021, BD040, BD041, BD042 with did-you-mean). Gherkin first: "Invalid agent id" (new BD013), "Diagnostic includes position", "One bad task does not hide others", "Unknown status", "Invalid priority", "Malformed lease timestamp"; verify: scenarios pass
- [x] 3.2 [model:sonnet] [after:3.1] Dependency integrity (BD030, BD031, BD032 with cycle path; self-dependency). Gherkin first: "Duplicate task IDs", "Unknown dependency", "Dependency cycle", plus unit tests for cycle detection; verify: scenarios pass
- [x] 3.3 [model:sonnet] [after:2.3,3.2] Dependency satisfaction and `derive(board, now)` precedence rules. Gherkin first: "Dependency satisfied", "Dependency on cancelled task", "Ready task", "Stale claim", "Blocked task"; verify: scenarios pass
- [x] 3.4 [model:sonnet] [after:3.3,2.5] Consistency warnings BD110–BD114. Gherkin first: "WIP limit exceeded", "Active task without agent", plus scenarios for BD110, BD113, BD114 as unit tests; verify: scenarios and unit tests pass

## 4. Mutations

- [x] 4.1 [model:opus] [after:2.5] Implement `setField` and `removeField` with minimal-diff guarantees (insert the field line at the canonical position in the field block, and never reflow other lines). Gherkin first: "Status change touches one line", plus a fast-check property that a random single-field mutation changes exactly one line; verify: scenario and property pass
- [x] 4.2 [model:sonnet] [after:4.1] Implement `appendLog` (creates the `Log:` section when absent), `toggleAcceptance`, and `addTask` (ID generation, appended at EOF with canonical template). Gherkin first: "Append log entry", "Add task"; verify: scenarios pass

## 5. Model, schema and docs

- [x] 5.1 [model:sonnet] [after:3.3,2.5] Implement `toJSON(board, {now})` and write `schema/board.schema.json`. Gherkin first: "Model validates against schema" (ajv over the corpus), plus golden `*.model.json` comparisons; verify: scenario passes
- [x] 5.2 [model:haiku] [after:3.4] Write `docs/diagnostics.md` (every code: meaning, example, fix) and a `tools/doc-check` step wired into `pnpm verify`. Gherkin first: "Every emitted code is documented"; verify: scenario passes and verify includes doc-check
- [x] 5.3 [model:haiku] [after:4.2,5.1] Write `docs/format.md` (normative reference plus an agent cheat-sheet) and `examples/*.board.md`; add a unit test asserting every example validates with zero errors; verify: the test passes
- [x] 5.4 [model:haiku] [after:5.1] Add a browser-safety test (esbuild `--platform=browser` bundle of `@boardy/core` must succeed with no Node built-ins) and a parse benchmark (`pnpm --filter @boardy/core bench`); verify: the test passes and the benchmark reports under 5ms for the 500-task corpus board

## Workflow follow-up

- Run `pnpm trace --strict --change add-board-format`, then archive the change.

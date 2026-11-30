# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Monorepo skeleton

- [x] 1.1 [model:haiku] [after:-] Create root `package.json` (private, `packageManager` pnpm pinned, engines node>=22, exact-version devDeps), `pnpm-workspace.yaml` (`packages/*`, `tools/*`), `turbo.json` (lint/typecheck/test/build pipelines), `.gitignore`, `.nvmrc`, `.editorconfig`; verify: `pnpm install` succeeds and `pnpm turbo run build --dry` lists the workspace
- [x] 1.2 [model:haiku] [after:1.1] Add `tsconfig.base.json` (strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, NodeNext) and `biome.json` (recommended rules, formatter on), with root scripts `lint`, `format`, `typecheck`; verify: `pnpm lint && pnpm typecheck` exit 0 on the empty workspace
- [x] 1.3 [model:haiku] [after:1.1] Add a shared Vitest config preset (`tools/vitest-preset`) with v8 coverage and per-package threshold support, and a root `test` script; verify: `pnpm test` exits 0 with "no test files" allowed

## 2. BDD harness and traceability

- [ ] 2.1 [model:sonnet] [after:1.2] Wire Cucumber.js (tsx loader, `strict: true`, `features/support/world.ts` with temp-dir fixture helpers) and the root `gherkin` script; write `features/dev-workflow/acceptance.feature` covering "Undefined step fails the run" first, then make it pass; verify: `pnpm gherkin` passes and the feature exercises an undefined step in a fixture
- [ ] 2.2 [model:sonnet] [after:2.1] Implement `tools/trace` (`pnpm trace [--strict] [--change <name>]`) per spec and design: openspec JSON ingestion, Gherkin parsing, the join, pending/strict, orphans with file:line, closest-name suggestion. Gherkin scenarios for all six traceability scenarios come first, plus unit tests for the matcher; verify: `pnpm gherkin --tags @dev-workflow` passes and `pnpm trace` on this repo reports dev-workflow coverage

## 3. Gates

- [ ] 3.1 [model:sonnet] [after:1.3,2.2] Implement `pnpm verify` (`tools/verify`): runs lint, format-check, typecheck, test with coverage, gherkin, trace, and `openspec validate --all --strict` sequentially, prints a step summary, and exits non-zero naming the failing step. Gherkin "All gates pass" and "One gate fails" first; verify: those scenarios pass and `pnpm verify` exits 0 on the repo
- [ ] 3.2 [model:sonnet] [after:1.2] Add `lefthook.yml` (pre-commit: biome check on staged files and typecheck; commit-msg: commitlint conventional) with a `prepare` script that installs hooks. Gherkin "Non-conventional commit message rejected" and "Lint error blocks commit" first, using a temp git repo fixture; verify: both scenarios pass
- [ ] 3.3 [model:sonnet] [after:2.1] Implement `tools/pin-check` (semver-range rejection, SHA-pinned `uses:` lint, `pnpm audit --audit-level high` with `audit-allowlist.json` expiry handling) and add it to verify. Gherkin "Unpinned action rejected" and "Range version rejected" first; verify: both scenarios pass and the repo itself passes pin-check
- [ ] 3.4 [model:sonnet] [after:1.3,3.1] Make coverage merge Vitest and Cucumber runs (c8 / NODE_V8_COVERAGE) and enforce thresholds in verify. Gherkin "Coverage drop fails verification" first, using a fixture package; verify: the scenario passes

## 4. CI and contributor docs

- [ ] 4.1 [model:haiku] [after:3.1,3.3] Author `.github/workflows/ci.yml` (matrix ubuntu/macos/windows, Node 22, pnpm cache, runs `pnpm verify`) plus `codeql.yml` and `.github/dependabot.yml`, with every action SHA-pinned; verify: `pnpm pin-check` passes on the workflows
- [ ] 4.2 [model:haiku] [after:4.1] Add `pnpm ci:local` (runs the CI job steps with `CI=true`, using `act` when installed and falling back to the scripted step list). Gherkin "Local CI run" first; verify: the scenario passes
- [ ] 4.3 [model:haiku] [after:3.1,3.2] Write `CONTRIBUTING.md` and root `AGENTS.md` (with `CLAUDE.md` importing it) covering the BDD loop, task line format, `pnpm verify` before ticking, the commit convention, and the feature-file layout; verify: the documented commands run as written

## Workflow follow-up

- Run `pnpm trace --strict --change bootstrap-dev-workflow`, then archive the change.

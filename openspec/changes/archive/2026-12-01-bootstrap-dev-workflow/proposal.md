# Proposal

## Why

Boardy will be built mostly by parallel AI subagents. Without hard, automated guardrails, specs, tests, and code drift apart quickly. This change sets up the monorepo and the quality gates that every later change depends on. The central gate is BDD traceability: every OpenSpec scenario must exist as a passing Gherkin scenario.

## What Changes

- pnpm + Turborepo monorepo skeleton with strict TypeScript, Biome lint/format, and Vitest.
- Cucumber.js wiring for Gherkin acceptance tests under `features/`.
- A spec↔Gherkin **traceability checker** (`pnpm trace`) that fails on missing or orphaned scenarios.
- `pnpm verify` as the single local gate (lint, typecheck, unit, gherkin, traceability, openspec validate).
- Lefthook pre-commit/commit-msg hooks (format, lint-staged, typecheck, Conventional Commits, `openspec validate --strict`).
- Coverage thresholds and the hook point for renderer bundle-size budgets.
- Supply-chain guardrails: pinned dependency versions, `pnpm audit` gate, Dependabot config, CodeQL workflow, SHA-pinned actions.
- GitHub Actions CI workflow (authored now, run locally via `pnpm ci:local` until a remote exists).

## Capabilities

### New Capabilities

- `dev-workflow`: The contributor-facing quality gates: verification command, traceability, hooks, coverage, and supply-chain checks.

### Modified Capabilities

None.

## Impact

- Creates the repo root: `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `biome.json`, `lefthook.yml`, `.github/`, `tools/trace/`, `features/`.
- All later changes rely on `pnpm verify` and on the `features/<capability>/` convention.

## Out of scope

- Publishing and release automation (Changesets, marketplace publishing). Deferred until a remote exists.
- JetBrains/Gradle build wiring. Owned by `add-jetbrains-plugin`.
- Renderer-specific budgets. This change only provides the hook point; `add-renderer` sets the numbers.

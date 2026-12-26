# Proposal

## Why

CI runs the full `pnpm verify` on three operating systems plus a JetBrains job, and has failed on every push. A check that is always red says nothing about a change.

## What Changes

- CI becomes one Linux job: lint, typecheck, build and unit tests.
- The CLI cold start benchmark stays in `pnpm verify` with its 150 ms budget, and is left out of CI because shared runners take about twice as long.
- `pnpm ci:local` runs the same steps as the new job.
- The README shows a build badge.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dev-workflow`: CI runs a light subset of `pnpm verify` on Linux instead of all of it on three operating systems.

## Out of scope

- Any change to the steps or thresholds of `pnpm verify`.
- Running the Gherkin, browser, VS Code or JetBrains tests in CI.
- Making `pnpm verify` work on Windows.
- The CodeQL workflow.

## Impact

- `.github/workflows/ci.yml`, `tools/verify/src/ci-local.ts`, `README.md` and `CONTRIBUTING.md`.
- Regressions that only the heavier tests or other operating systems would show are no longer caught by CI. Contributors run `pnpm verify` before pushing.

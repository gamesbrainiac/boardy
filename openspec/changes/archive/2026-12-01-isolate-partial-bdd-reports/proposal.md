# Proposal

## Why

Every BDD runner writes its results report to one fixed path, even when the run is filtered (`pnpm gherkin --tags …`, Playwright `--grep`, `BOARDY_FEATURES_DIR`, `CUCUMBER_FEATURES`). A filtered run therefore replaces the full report with a subset. `pnpm trace --results` then lists every other scenario as "not executed", until someone does a full run. `pnpm verify` is unaffected, because it always runs everything first. But standalone trace checks give false alarms, and this happened repeatedly while building Boardy.

## What Changes

- Every runner detects a filtered run and writes its report to a partial location that the traceability checker never reads. The full report keeps the last complete run's results.
- This applies to the root cucumber-js runner, playwright-bdd (renderer and live-preview), the VS Code extension host, and cucumber-jvm (JetBrains).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dev-workflow`: adds a requirement that filtered runs keep the full report.

## Impact

`cucumber.mjs`, `tools/verify/src/gherkin.ts`, `packages/renderer/playwright.config.ts`, `packages/vscode/test/suite/index.ts`, the JetBrains Gradle test configuration and runner, `.gitignore`, and the turbo outputs.

## Out of scope

- Merging partial results into full reports.

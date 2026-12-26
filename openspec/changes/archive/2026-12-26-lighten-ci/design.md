# Design

## Decisions

- **One job.** Lint, typecheck, build and unit tests need no browser, JDK or VS Code download, so the job stays short.
- **Benchmark excluded by name in the workflow.** The test file and its budget do not change, so `pnpm verify` still enforces 150 ms.
- **Workflow named `build`.** GitHub uses the workflow name as the badge label.

## Test layers

- `dev-workflow`: Gherkin acceptance, through the existing "Local CI run" scenario.

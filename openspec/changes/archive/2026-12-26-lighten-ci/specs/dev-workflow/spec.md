# dev-workflow Specification

## MODIFIED Requirements

### Requirement: CI parity
The CI workflow SHALL run lint, typecheck, build and unit tests on Linux for every push to `main` and every pull request. It SHALL leave out the JetBrains plugin and the CLI cold start benchmark. `pnpm verify` SHALL remain the full gate. `pnpm ci:local` SHALL run the CI job locally.

#### Scenario: Local CI run
- **WHEN** a contributor runs `pnpm ci:local`
- **THEN** the same steps as the CI workflow execute locally and the exit code reflects their result

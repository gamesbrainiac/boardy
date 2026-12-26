# dev-workflow Specification

## Purpose

Defines the automated quality gates that every contribution to Boardy must pass, locally and in CI, so that specs, acceptance tests, and code stay consistent.

## Requirements

### Requirement: Single verification command
The repository SHALL provide `pnpm verify`, which runs lint, format check, typecheck, unit tests, Gherkin acceptance tests, the traceability check, and `openspec validate --all --strict`. It SHALL exit non-zero if any step fails.

#### Scenario: All gates pass
- **GIVEN** a clean checkout where every gate passes
- **WHEN** a contributor runs `pnpm verify`
- **THEN** the command exits with code 0

#### Scenario: One gate fails
- **GIVEN** a checkout containing a type error in any package
- **WHEN** a contributor runs `pnpm verify`
- **THEN** the command exits non-zero
- **AND** the output names the failing step

### Requirement: Spec scenarios are traced to Gherkin scenarios
The traceability checker SHALL collect every scenario from `openspec/specs/**` and from active change deltas under `openspec/changes/*/specs/**`, and every Gherkin scenario under `features/<capability>/`. It SHALL match them by capability and exact scenario name.

#### Scenario: Every spec scenario has a Gherkin counterpart
- **GIVEN** each spec scenario for capability `board-format` has a Gherkin scenario with the same name in a feature file tagged `@board-format`
- **WHEN** the traceability check runs
- **THEN** it reports full coverage and exits 0

#### Scenario: Spec scenario without Gherkin counterpart
- **GIVEN** a spec scenario "Duplicate task IDs" in capability `board-validation` with no matching Gherkin scenario
- **WHEN** the traceability check runs
- **THEN** it exits non-zero
- **AND** it lists `board-validation › Duplicate task IDs` as untested

#### Scenario: Orphaned Gherkin scenario
- **GIVEN** a Gherkin scenario tagged `@cli` whose name matches no spec scenario in capability `cli`
- **WHEN** the traceability check runs
- **THEN** it exits non-zero
- **AND** it lists the feature file and line of the orphan

#### Scenario: Pending scenarios allowed for active changes
- **GIVEN** a spec scenario belongs to an active (unarchived) change and has no Gherkin counterpart
- **WHEN** the traceability check runs without `--strict`
- **THEN** the scenario is reported as pending and does not fail the check

#### Scenario: Strict mode before archive
- **GIVEN** a spec scenario belongs to an active change and has no Gherkin counterpart
- **WHEN** the traceability check runs with `--strict --change <name>`
- **THEN** it exits non-zero and lists the scenario as untested

### Requirement: Gherkin scenarios must pass
Every Gherkin scenario that is traced to a spec scenario SHALL execute and pass. Scenarios with undefined or pending steps SHALL fail the acceptance run.

#### Scenario: Undefined step fails the run
- **GIVEN** a feature file containing a step with no step definition
- **WHEN** the acceptance tests run
- **THEN** the run exits non-zero and names the undefined step

#### Scenario: Traced scenario that did not run
- **GIVEN** a Gherkin scenario traced to a spec scenario, with no passing result in any runner's result report
- **WHEN** the traceability check runs with `--results`
- **THEN** it exits non-zero and lists the scenario as not executed

### Requirement: Pre-commit guardrails
The repository SHALL install git hooks on `pnpm install`. The pre-commit hook SHALL format-check and lint staged files and run the typecheck. The commit-msg hook SHALL reject messages that are not Conventional Commits.

#### Scenario: Non-conventional commit message rejected
- **WHEN** a contributor commits with the message "fixed stuff"
- **THEN** the commit is rejected with a message explaining the Conventional Commits format

#### Scenario: Lint error blocks commit
- **GIVEN** a staged TypeScript file with a lint error
- **WHEN** a contributor commits
- **THEN** the commit is rejected and the lint error is shown

### Requirement: Coverage thresholds
Unit plus acceptance test coverage SHALL be at least 90% lines and 85% branches for `packages/core` and `packages/cli`, and at least 80% lines for `packages/renderer`. Falling below a threshold SHALL fail `pnpm verify`.

#### Scenario: Coverage drop fails verification
- **GIVEN** `packages/core` line coverage is 88%
- **WHEN** `pnpm verify` runs
- **THEN** it exits non-zero and reports the package and metric below threshold

### Requirement: Supply-chain guardrails
Dependencies SHALL be pinned to exact versions. `pnpm verify` SHALL fail on any high or critical `pnpm audit` advisory not listed in an allowlist with a justification. CI workflows SHALL reference third-party actions by full commit SHA.

#### Scenario: Unpinned action rejected
- **GIVEN** a workflow file using `actions/checkout@v4`
- **WHEN** the workflow lint step runs
- **THEN** it fails and names the unpinned action

#### Scenario: Range version rejected
- **GIVEN** a package.json dependency declared as `^1.2.3`
- **WHEN** `pnpm verify` runs
- **THEN** it fails and names the package and dependency

### Requirement: CI parity
The CI workflow SHALL run lint, typecheck, build and unit tests on Linux for every push to `main` and every pull request. It SHALL leave out the JetBrains plugin and the CLI cold start benchmark. `pnpm verify` SHALL remain the full gate. `pnpm ci:local` SHALL run the CI job locally.

#### Scenario: Local CI run
- **WHEN** a contributor runs `pnpm ci:local`
- **THEN** the same steps as the CI workflow execute locally and the exit code reflects their result

### Requirement: Gherkin uses the spec's literal values
With `--literals`, the traceability checker SHALL extract literal tokens from each spec scenario: backtick spans, double-quoted strings, task ids, `BDnnn` codes, ISO-8601 timestamps and hex colours. It SHALL fail when a literal is absent from the matched Gherkin scenario unless a `# literal-waiver: <literal> — <reason>` comment covers it. `pnpm verify` SHALL run with `--literals`.

#### Scenario: Missing spec literal fails
- **GIVEN** a spec scenario mentioning `T-007` and line 42, and its Gherkin scenario using `T-003`
- **WHEN** `pnpm trace --literals` runs
- **THEN** it exits non-zero and reports `T-007` as missing for that scenario

#### Scenario: Drift is reported as a warning
- **GIVEN** a Gherkin scenario that contains every spec literal and also uses an extra task id `T-099` not in the spec
- **WHEN** `pnpm trace --literals` runs
- **THEN** it exits 0 and prints a drift warning naming `T-099`

#### Scenario: Waiver accepted
- **GIVEN** a Gherkin scenario missing spec literal `#123456` with a comment `# literal-waiver: #123456 — host theme uses rgb() form`
- **WHEN** `pnpm trace --literals` runs
- **THEN** the scenario passes, and the waiver is listed in the report

#### Scenario: Waiver without reason rejected
- **GIVEN** a comment `# literal-waiver: T-007` with no reason
- **WHEN** `pnpm trace --literals` runs
- **THEN** it exits non-zero reporting the malformed waiver

### Requirement: Test fixture boards are valid
Every `*.board.md` file under `features/`, `packages/*/test-fixtures/`, `packages/*/corpus/` and `examples/` SHALL validate with zero errors, except files named `*.invalid.board.md`. `pnpm verify` SHALL fail when an unmarked fixture has errors, naming the file and its diagnostics.

#### Scenario: Invalid unmarked fixture fails verification
- **GIVEN** a fixture `packages/vscode/test-fixtures/plan.board.md` whose tasks use `column: todo` instead of `status: todo`
- **WHEN** the fixture check runs
- **THEN** it exits non-zero and reports `BD020` for `plan.board.md`

#### Scenario: Intentionally invalid fixture allowed
- **GIVEN** a fixture named `blocked.invalid.board.md` with a `BD021` error
- **WHEN** the fixture check runs
- **THEN** it exits 0

### Requirement: Filtered runs keep the full report
A BDD run restricted by tags, scenario names, feature paths, grep patterns or a features-directory override SHALL write its results report to a partial location that the traceability checker does not read. The runner's full report SHALL be left untouched. An unfiltered run SHALL write the full report as before.

#### Scenario: Tagged run leaves full report intact
- **GIVEN** a full `pnpm gherkin` run has written `reports/bdd/cucumber-js.json`
- **WHEN** `pnpm gherkin --tags @board-format` runs
- **THEN** `reports/bdd/cucumber-js.json` is unchanged and the run's results are written to `reports/bdd-partial/cucumber-js.json`

#### Scenario: Trace ignores partial reports
- **GIVEN** a full report where every traced scenario passed, and a partial report in `reports/bdd-partial/` listing one of them as failed
- **WHEN** `pnpm trace --results` runs
- **THEN** it exits 0

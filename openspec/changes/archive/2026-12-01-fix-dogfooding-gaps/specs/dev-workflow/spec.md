# Spec Delta

## ADDED Requirements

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

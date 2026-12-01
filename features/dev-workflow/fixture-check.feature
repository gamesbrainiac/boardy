@dev-workflow
Feature: Test fixture boards are valid
  Every fixture board must validate unless it is explicitly marked as intentionally invalid.

  Scenario: Invalid unmarked fixture fails verification
    Given a fixture "packages/vscode/test-fixtures/plan.board.md" whose tasks use "column: todo" instead of "status: todo"
    When the fixture check runs
    Then it exits non-zero and reports "BD020" for "plan.board.md"

  Scenario: Intentionally invalid fixture allowed
    Given a fixture named "blocked.invalid.board.md" with a "BD021" error
    When the fixture check runs
    Then it exits 0

@dev-workflow
Feature: Gherkin uses the spec's literal values
  The traceability checker compares literal tokens of spec steps with the matched Gherkin scenario.

  Scenario: Missing spec literal fails
    Given a spec scenario "Handle task" for capability "widget" with the step "a task `T-007` at line 42"
    And a Gherkin scenario "Handle task" for capability "widget" using the text "task T-003 at line 42"
    When the traceability check runs "pnpm trace --literals"
    Then the traceability exit code is non-zero
    And the traceability output reports "T-007" as a missing literal

  Scenario: Drift is reported as a warning
    Given a spec scenario "Handle task" for capability "widget" with the step "a task `T-003`"
    And a Gherkin scenario "Handle task" for capability "widget" using the text "task T-003 and task T-099"
    When the traceability check runs "pnpm trace --literals"
    Then the traceability exit code is 0
    And the traceability output prints a drift warning naming "T-099"

  Scenario: Waiver accepted
    Given a spec scenario "Paint it" for capability "widget" with the step "the colour is `#123456`"
    And a Gherkin scenario "Paint it" for capability "widget" using the text "the colour is rgb" and the waiver "# literal-waiver: #123456 — host theme uses rgb() form"
    When the traceability check runs "pnpm trace --literals"
    Then the traceability exit code is 0
    And the traceability output lists the waiver for "#123456"

  Scenario: Waiver without reason rejected
    Given a spec scenario "Handle task" for capability "widget" with the step "a task `T-003`"
    And a Gherkin scenario "Handle task" for capability "widget" using the text "task T-003" and the waiver "# literal-waiver: T-007"
    When the traceability check runs "pnpm trace --literals"
    Then the traceability exit code is non-zero
    And the traceability output reports a malformed waiver

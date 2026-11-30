@live-preview
Feature: Reveal and shutdown
  `boardy view` prints the source location of a revealed task and exits cleanly on signals.

  Scenario: Reveal prints file and line
    Given a board file "plan.board.md" whose task T-003 heading is on line 22
    And a browser showing "plan.board.md"
    When the user activates the reveal action of T-003 in the preview page
    Then stdout prints "plan.board.md:22"

  Scenario: Ctrl-C exits cleanly
    Given a board file "plan.board.md" with T-001 in "ready"
    And a running preview server on an ephemeral port
    When the preview receives SIGINT
    Then it exits with code 0 within 2 seconds
    And no stack trace is printed

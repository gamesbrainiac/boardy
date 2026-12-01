@live-preview
Feature: Start preview server
  `boardy view` serves a local page that renders a board file.

  Scenario: Serve a board file
    Given a valid board file "plan.board.md"
    When "boardy view plan.board.md --no-open" runs
    Then it prints a loopback URL "http://127.0.0.1:<port>/"
    And the page renders the board

  Scenario: Ambiguous board file
    Given board files "a.board.md" and "b.board.md"
    When "boardy view --no-open" runs
    Then the command exits with code 2
    And the output lists "a.board.md" and "b.board.md"

  Scenario: Missing file
    When "boardy view missing.board.md --no-open" runs
    Then the command exits with code 2
    And the output says "not found"

  Scenario: Port in use
    Given a valid board file "plan.board.md"
    And port 4387 is already bound
    When "boardy view plan.board.md --no-open" runs without "--port"
    Then it prints a loopback URL on a port other than 4387

  Scenario: Path traversal rejected
    Given a valid board file "plan.board.md"
    And a running preview server
    When a client requests "/../../etc/passwd"
    Then the response status is 404

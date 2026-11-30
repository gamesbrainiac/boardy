@cli
Feature: Claim and heartbeat commands
  `boardy claim` moves a task to the first active column and takes a lease; `boardy heartbeat`
  extends the lease of the owning agent. Agent identity comes from --agent or BOARDY_AGENT.

  Background:
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      lease: 30m
      ---

      ### T-001 First task
      status: ready

      ### T-002 Second task
      status: ready
      depends: T-001
      """
    And the current time is "2026-11-30T21:00:00Z"

  Scenario: Claim ready task
    When I run "boardy claim T-001 --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "doing"
    And task "T-001" in "plan.board.md" has agent "a"
    And task "T-001" in "plan.board.md" has lease "2026-11-30T21:30:00Z"
    And the last log entry of task "T-001" in "plan.board.md" is "2026-11-30T21:00:00Z a: claimed"

  Scenario: Missing agent identity
    Given the environment variable BOARDY_AGENT is unset
    When I run "boardy claim T-001"
    Then the exit code is 2
    And stderr contains "BOARDY_AGENT"
    And stderr contains "--agent"

  Scenario: Agent from environment
    Given the environment variable BOARDY_AGENT is "backend-1"
    When I run "boardy claim T-001"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has agent "backend-1"

  Scenario: Claim blocked task rejected
    When I run "boardy claim T-002 --agent a"
    Then the exit code is 3
    And stderr contains "T-001"
    And the file "plan.board.md" does not contain "agent: a"

  Scenario: Heartbeat extends lease
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      lease: 30m
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:05:00Z
      """
    When I run "boardy heartbeat T-001 --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has lease "2026-11-30T21:30:00Z"

  Scenario: Heartbeat by non-owner
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      lease: 30m
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:05:00Z
      """
    When I run "boardy heartbeat T-001 --agent b"
    Then the exit code is 3
    And task "T-001" in "plan.board.md" has lease "2026-11-30T21:05:00Z"

  Scenario: JSON error output
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      lease: 30m
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:10:00Z
      """
    When I run "boardy claim T-001 --agent b --json"
    Then the exit code is 3
    And the JSON field "ok" equals "false"
    And the JSON field "error.code" equals "conflict"

@cli
Feature: Move, release and done commands
  `boardy move` enforces WIP limits, `boardy release` hands a task back, and `boardy done`
  completes a task or sends it to review, gated on its Acceptance items.

  Background:
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      lease: 30m
      columns:
        - { id: backlog, kind: backlog }
        - { id: ready, kind: ready }
        - { id: doing, kind: active, wip: 2 }
        - { id: review, kind: review }
        - { id: done, kind: done }
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:20:00Z

      Acceptance:
      - [x] first
      - [ ] second
      - [ ] third

      ### T-002 Second task
      status: doing
      agent: b
      lease: 2026-11-30T21:20:00Z

      ### T-003 Third task
      status: doing
      agent: c
      lease: 2026-11-30T21:20:00Z

      ### T-009 Ninth task
      status: ready
      """
    And the current time is "2026-11-30T21:00:00Z"

  Scenario: WIP limit enforced
    When I run "boardy move T-009 doing --agent a"
    Then the exit code is 3
    And the file "plan.board.md" is unchanged
    And task "T-009" in "plan.board.md" has status "ready"

  Scenario: Force past WIP limit
    When I run "boardy move T-009 doing --agent a --force"
    Then the exit code is 0
    And task "T-009" in "plan.board.md" has status "doing"
    And the last log entry of task "T-009" in "plan.board.md" is "2026-11-30T21:00:00Z a: moved to doing (forced past WIP limit 2)"

  Scenario: Release own task
    When I run "boardy release T-001 --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "ready"
    And task "T-001" in "plan.board.md" has no agent
    And task "T-001" in "plan.board.md" has no lease

  Scenario: Complete task
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:20:00Z
      """
    When I run "boardy done T-001 --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "done"
    And task "T-001" in "plan.board.md" has agent "a"
    And task "T-001" in "plan.board.md" has no lease

  Scenario: Send to review
    Given a board file "plan.board.md":
      """
      ---
      boardy: 1
      title: Plan
      ---

      ### T-001 First task
      status: doing
      agent: a
      lease: 2026-11-30T21:20:00Z
      """
    When I run "boardy done T-001 --review --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "review"
    And task "T-001" in "plan.board.md" has agent "a"

  Scenario: Unticked acceptance blocks done
    When I run "boardy done T-001 --agent a"
    Then the exit code is 3
    And stderr contains "second"
    And stderr contains "third"
    And stderr does not contain "first"
    And the file "plan.board.md" is unchanged

  Scenario: Force past acceptance gate
    When I run "boardy done T-001 --force --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "done"
    And the last log entry of task "T-001" in "plan.board.md" is "2026-11-30T21:00:00Z a: done (forced past unticked acceptance: second; third)"

  Scenario: Review is not gated
    When I run "boardy done T-001 --review --agent a"
    Then the exit code is 0
    And task "T-001" in "plan.board.md" has status "review"

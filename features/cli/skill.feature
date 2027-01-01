@cli
Feature: Agent skill installation
  `boardy skill install` writes the bundled agent skill into a project. It needs no board.

  Scenario: Install the skill
    When I run "boardy skill install"
    Then the exit code is 0
    And the file ".claude/skills/boardy/SKILL.md" contains "name: boardy"

  Scenario: Install the skill into another directory
    When I run "boardy skill install --dir .agents/skills"
    Then the exit code is 0
    And the file ".agents/skills/boardy/SKILL.md" contains "name: boardy"

  Scenario: Reinstalling an unchanged skill
    When I run "boardy skill install"
    Then the exit code is 0
    When I run "boardy skill install --json"
    Then the exit code is 0
    And the JSON field "data.status" equals "unchanged"

  Scenario: Skill install refuses to overwrite local edits
    Given a board file ".claude/skills/boardy/SKILL.md":
      """
      my own notes
      """
    When I run "boardy skill install"
    Then the exit code is 2
    And stderr contains "--force"
    And the file ".claude/skills/boardy/SKILL.md" contains "my own notes"

  Scenario: Skill install with force
    Given a board file ".claude/skills/boardy/SKILL.md":
      """
      my own notes
      """
    When I run "boardy skill install --force"
    Then the exit code is 0
    And the file ".claude/skills/boardy/SKILL.md" contains "name: boardy"
    And the file ".claude/skills/boardy/SKILL.md" does not contain "my own notes"

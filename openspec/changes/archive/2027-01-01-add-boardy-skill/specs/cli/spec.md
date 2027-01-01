## ADDED Requirements

### Requirement: Skill install command
`boardy skill install [--dir <path>] [--force]` SHALL write the agent skill bundled with the CLI to `<dir>/boardy/SKILL.md`, creating missing directories. `<dir>` SHALL default to `.claude/skills` in the current directory. The command SHALL NOT need a board or an agent id. When the target file exists with different content it SHALL exit 2 and leave the file unchanged, unless `--force` is given.

#### Scenario: Install the skill
- **WHEN** `boardy skill install` runs in a directory without a board
- **THEN** it exits with code 0
- **AND** the file `.claude/skills/boardy/SKILL.md` contains `name: boardy`

#### Scenario: Install the skill into another directory
- **WHEN** `boardy skill install --dir .agents/skills` runs
- **THEN** it exits with code 0
- **AND** the file `.agents/skills/boardy/SKILL.md` contains `name: boardy`

#### Scenario: Reinstalling an unchanged skill
- **GIVEN** `boardy skill install` has run
- **WHEN** `boardy skill install --json` runs
- **THEN** it exits with code 0 and the JSON field `data.status` is `unchanged`

#### Scenario: Skill install refuses to overwrite local edits
- **GIVEN** the file `.claude/skills/boardy/SKILL.md` contains `my own notes`
- **WHEN** `boardy skill install` runs
- **THEN** it exits with code 2 and stderr mentions `--force`
- **AND** the file still contains `my own notes`

#### Scenario: Skill install with force
- **GIVEN** the file `.claude/skills/boardy/SKILL.md` contains `my own notes`
- **WHEN** `boardy skill install --force` runs
- **THEN** it exits with code 0
- **AND** the file contains `name: boardy` and no longer contains `my own notes`

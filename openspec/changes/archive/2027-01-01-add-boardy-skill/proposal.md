# Proposal

## Why

Agents only learn how to work a board when someone pastes `docs/agents.md` into their brief. Coding agents load skills by themselves when a task matches, so a Boardy skill removes that manual step.

## What Changes

- A `boardy` skill in `skills/boardy/SKILL.md`: when to use Boardy, the claim loop, exit codes and the rules from the agent guide.
- `boardy skill install` writes the skill bundled with the CLI into a project.
- The landing page presents the skill directly below the hero, with a command that installs it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cli`: new `boardy skill install` command.
- `website`: the landing page presents the skill.

## Out of scope

- Publishing a new npm version.
- A Claude Code plugin or marketplace entry.
- Installing into the user's home directory by default.
- Detecting which agents a project uses.

## Impact

- `packages/cli` gains a command, and its build copies `skills/` into `dist`.
- `docs/cli.md`, `docs/agents.md` and `README.md` describe the skill.

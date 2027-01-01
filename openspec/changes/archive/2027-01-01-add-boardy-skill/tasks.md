# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Skill

- [x] 1.1 [model:opus] [after:-] Write `skills/boardy/SKILL.md`, bundle it in the CLI build and add `boardy skill install`, with the `cli` Gherkin scenarios first, and document it in `docs/cli.md`, `docs/agents.md` and `README.md`; verify: `pnpm gherkin --tags "@cli"` and the CLI unit tests pass
- [x] 1.2 [model:opus] [after:1.1] Present the skill on the landing page directly below the hero, with the `website` Gherkin scenario first; verify: `pnpm gherkin --tags "@website"` passes, the page is checked in a browser at desktop and phone widths, and `pnpm verify` passes

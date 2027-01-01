# Design

## Decisions

- **One copy at the repository root.** `skills/boardy/SKILL.md` is where skill installers look, so `npx skills add gamesbrainiac/boardy --skill boardy` works straight from GitHub. The CLI build copies the same file into `dist/skills`.
- **The CLI build watches markdown.** The shared Turbo build ignores `*.md`, which would serve a stale skill from its cache. `packages/cli/turbo.json` overrides the inputs to include `skills/`.
- **Default directory is `.claude/skills`.** `--dir` selects another skills directory, such as `.agents/skills`. Guessing from the project's contents would make the result hard to predict.
- **Local edits are safe.** An identical file is reported as unchanged. A different one is refused with exit 2 unless `--force` is passed.
- **No board and no agent id.** The command does not touch a board, so it skips discovery and identity.
- **The landing page uses the `npx skills` command.** It works as soon as the change is on `main`. `boardy skill install` needs the next npm release, so the page does not advertise it yet.
- **The skill is a condensed guide.** It links to `docs/agents.md` for detail. A unit test checks that every `boardy` command it names exists.

## Test layer

Gherkin acceptance tests cover the command and the landing page. Unit tests cover the skill's content.

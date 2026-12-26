# Contributing to Boardy

Boardy is a pnpm + Turborepo monorepo. Node 22+, pnpm pinned via `packageManager`.

```sh
pnpm install   # also runs `lefthook install` via the prepare script
pnpm verify    # every gate; run before you call work done
```

## The BDD loop

Every OpenSpec scenario has a matching Gherkin scenario. Work in this order:

1. **Spec scenario.** Write or extend the scenario in `openspec/changes/<change>/specs/<capability>/spec.md`. Scenario names are unique within a capability.
2. **Gherkin.** Add a scenario with the exact same name to `features/<capability>/*.feature`. The Feature must carry a Feature-level `@<capability>` tag.
3. **Red.** Add step definitions and run the scenario. It must fail for the right reason.
4. **Green.** Implement until the scenario passes, then run `pnpm verify`.

```gherkin
@dev-workflow
Feature: Single verification command

  Scenario: All gates pass
    Given a verify run whose steps all pass
    When verify runs
    Then verify exits with code 0
```

## Feature layout and runners

Feature files live at the repo root, one directory per capability. The runner depends on the capability:

| Capability                                                                     | Feature path                 | Runner                                     | Command                               |
| ------------------------------------------------------------------------------ | ---------------------------- | ------------------------------------------ | ------------------------------------- |
| `dev-workflow`, `board-format`, `board-validation`, `board-concurrency`, `cli` | `features/<capability>/`     | Cucumber.js (strict)                       | `pnpm gherkin`                        |
| `website`                                                                      | `features/<capability>/`     | Cucumber.js (strict)                       | `pnpm gherkin`                        |
| `board-renderer`, `live-preview`                                               | `features/<capability>/`     | playwright-bdd (Chromium)                  | `pnpm --filter @boardy/renderer bdd`  |
| `vscode-extension`                                                             | `features/vscode-extension/` | Cucumber inside the VS Code extension host | `pnpm --filter boardy-vscode bdd`     |
| `jetbrains-plugin`                                                             | `features/jetbrains-plugin/` | cucumber-jvm                               | `pnpm --filter boardy-jetbrains test` |

Shared pieces:

- Step definitions: `features/step_definitions/<capability>/`
- World and fixtures: `features/support/`
- The root Cucumber config (`cucumber.mjs`) excludes the renderer, live-preview, VS Code and JetBrains paths, so `pnpm gherkin` only runs the Node-side capabilities.

Undefined or pending steps fail the run (`strict: true`).

## Commands

| Command                               | What it does                                                                                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm verify`                         | Runs lint, typecheck, test, bdd, gherkin, coverage, trace, pin-check and `openspec validate --all --strict` in order. Stops at the first failure and names it. `--continue` keeps going. |
| `pnpm trace`                          | Checks spec scenarios against Gherkin scenarios by capability and name. Pending is allowed for active changes.                                                                           |
| `pnpm trace --literals[=report]`      | Also checks that each Gherkin scenario uses its spec scenario's literal values (backticks, quoted strings, task ids, BD codes, timestamps, hex colours). `pnpm verify` enforces it.      |
| `pnpm trace --strict --change <name>` | Fails on any untested scenario in the named active change. Run before archiving.                                                                                                         |
| `pnpm pin-check`                      | Rejects semver ranges in `package.json` and `uses:` lines not pinned to a 40-char SHA. Runs `pnpm audit --audit-level high` unless `--skip-audit` is passed.                             |
| `pnpm gherkin --tags "@<capability>"` | Runs only the scenarios with that tag. Add `--dry-run` to check step wiring without executing.                                                                                           |
| `pnpm bdd`                            | Runs the playwright-bdd suites through Turbo.                                                                                                                                            |
| `pnpm site`                           | Builds the website (landing page plus one page per file in `docs/`) into `tools/site/dist`. Fails on broken links between docs.                                                          |

## Exact version pinning

- Use exact versions everywhere: `"typescript": "7.0.2"`, not `"^7.0.2"`. The only exception is `workspace:*`.
- Pin GitHub Actions to a full 40-character commit SHA, with a comment for the tag.
- `pnpm-lock.yaml` is committed. Do not hand-edit it.
- `pnpm pin-check` enforces both rules, and `pnpm verify` runs it.

## Commit messages

Commits follow Conventional Commits, enforced by commitlint (`@commitlint/config-conventional`) in the `commit-msg` hook:

```
feat(cli): add claim command
fix(core): handle CRLF line endings in frontmatter
chore(deps): bump biome to 2.6.9
```

Allowed types include `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci` and `build`.

## Backfilling history (repo-only)

`pnpm backfill:history` is a repo tool, not part of the `boardy` CLI or the published packages. It is for repos that adopt Boardy partway through a project. Tasks that were already done when their board was synced have no `done` Log entry, so graph replay shows them as "finished before history began".

The tool appends one `done` Log entry to each done task that lacks one. The entry's timestamp is the commit time of the first git revision in which that task's checkbox in `tasks.md` was ticked, and its agent is the task's model-tier agent. Timestamps are commit times, so tasks completed in the same commit share one. The run is idempotent: tasks that already have a `done` event are skipped. Tasks it cannot resolve are reported and left unchanged.

```sh
pnpm backfill:history --dry-run
```

Options: `--dry-run` prints the entries it would write and writes nothing. `--file <board>` picks the board (default `boardy.board.md`). `--root <dir>` sets the repo root.

## Git hooks

Lefthook runs on commit:

- `pre-commit`: Biome check on staged files, then `pnpm typecheck`. Target under 10 seconds.
- `commit-msg`: commitlint.

The heavy gates run in `pnpm verify`, on your machine.

## CI

GitHub Actions runs one light Linux job on every push to `main` and every pull request: lint, typecheck, build and unit tests. It leaves out the Gherkin, browser, VS Code and JetBrains tests, the spec checks and the CLI cold start benchmark, so a green build does not replace `pnpm verify`. Run `pnpm verify` before you push.

`pnpm ci:local` runs the same steps as the CI job.

## OpenSpec workflow

Changes are planned and tracked with OpenSpec. Use the matching skill at each step:

1. **Propose.** `openspec-propose` creates `proposal.md`, `design.md`, `specs/` and `tasks.md` under `openspec/changes/<name>/`.
2. **Apply.** `openspec-apply-change` works through `tasks.md`. Each task is one agent, one concern. Run `pnpm verify` before ticking a task.
3. **Trace.** Run `pnpm trace --strict --literals --results --change <name>`. Every spec scenario must have a passing Gherkin counterpart that uses the spec's literal values. If a literal truly can't be reproduced, add `# literal-waiver: <literal> — <reason>` inside the scenario. The reason must be true and specific, because reviewers read every waiver. Never waive to hide a broken fixture; fix the fixture.
4. **Fixtures.** Every fixture board must validate (`pnpm fixture-check`). Name intentionally invalid ones `*.invalid.board.md`.
5. **Archive.** `openspec-archive-change` finalizes the change and moves it to `openspec/changes/archive/`.

Task line format (from `openspec/config.yaml`):

```
- [ ] N.M [model:<haiku|sonnet|opus>] [after:<ids or ->] <description>; verify: <how>
```

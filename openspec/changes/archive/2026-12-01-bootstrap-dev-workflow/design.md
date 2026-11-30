# Design

## Context

This is a greenfield repo. Most code will be written by parallel subagents on different model tiers, so the guardrails must be mechanical (exit codes) rather than conventions that depend on someone remembering them. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:**
- One command (`pnpm verify`) that a subagent runs before ticking any task.
- Tracing from spec scenario to Gherkin scenario to passing test, by name.
- A fast pre-commit hook (under 10s on staged files). The heavy gates run in `verify` and CI.

**Non-Goals:**
- Release automation and publishing.
- Running GitHub Actions remotely. There is no remote yet.

## Decisions

- **Turborepo + pnpm workspaces.** Caches per-package lint, typecheck, and test so parallel agents don't re-run untouched packages. *Alternative:* Nx is heavier and more opinionated.
- **Biome instead of ESLint + Prettier.** A single fast binary with near-zero config, and fewer ways for agents to mess up formatting. *Trade-off:* fewer plugin rules. Accepted.
- **Cucumber.js for Gherkin.** Step definitions in TypeScript are loaded via `tsx`. Step definitions live in `features/step_definitions/<capability>/`, and shared world/fixtures in `features/support/`. `strict: true`, so undefined or pending steps fail. The renderer uses `playwright-bdd`, which compiles the same `.feature` files into Playwright tests (configured in `add-renderer`). The traceability checker is runner-agnostic because it only reads `.feature` files.
- **Traceability join key.** It joins on (capability, scenario name). Capability comes from a Feature-level tag `@<capability>`, and the scenario name must match exactly after whitespace trimming. Spec scenarios are read through `openspec show <id> --json` (main specs) and `openspec show <change> --json --deltas-only` (active changes), so the checker always agrees with the OpenSpec parser. Gherkin is parsed with `@cucumber/gherkin`. Removed requirements in deltas are subtracted from the expected set.
- **Pending vs strict.** Scenarios from active changes may be pending during development. The apply workflow runs `pnpm trace --strict --change <name>` before a change is archived, and `verify` treats any untested scenario from a main spec as a hard failure.
- **Lefthook instead of Husky.** A single Go binary, parallel jobs, and no shell scripts in `.husky/`. commitlint uses `@commitlint/config-conventional`.
- **Pin checker (`tools/pin-check`).** A small script that rejects semver ranges in any `package.json` (except `workspace:*`) and `uses:` lines not pinned to a 40-character SHA. `pnpm audit --audit-level high` runs with an allowlist in `audit-allowlist.json` (`{ id, reason, expires }`).
- **Coverage.** Vitest v8 coverage merges with Cucumber coverage via `c8` (both run under NODE_V8_COVERAGE), so acceptance tests count. Thresholds live in each package's `vitest.config.ts`.
- **Test layers.** All dev-workflow scenarios run as Gherkin acceptance tests against temporary fixture repos created in `os.tmpdir()`. Helpers get unit tests where useful.

## Risks / Trade-offs

- [Gherkin tests that shell out to `pnpm verify` are slow] → Fixture repos are tiny, and those scenarios are tagged `@slow` and run in verify but not in pre-commit.
- [Exact-name join is brittle when a spec scenario is renamed] → The checker suggests the closest Gherkin name (Levenshtein distance) when it reports a miss.
- [Windows path quirks in hooks/tools] → The CI matrix includes windows-latest, and tools use `node:path` only.

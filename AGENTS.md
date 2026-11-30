# Agent rules

Human-facing workflow is in `CONTRIBUTING.md`. These are the rules for agents.

- **Task line format.** Tasks in `openspec/changes/*/tasks.md` use exactly:
  `- [ ] N.M [model:<haiku|sonnet|opus>] [after:<ids or ->] <description>; verify: <how>`
- **Verify before done.** Run `pnpm verify` and get exit 0 before reporting a task done. If it fails on work outside your task, say so and name the failing step.
- **Never weaken a gate.** Do not lower thresholds, add skips, widen allowlists, delete or tag-out scenarios, or edit `pnpm verify` steps to make a check pass. Fix the code or report the blocker.
- **Stay in your files.** Only touch the files your task names. If you need another file, stop and report it.
- **Exact versions only.** No `^` or `~` in `package.json`. Actions are pinned to a 40-character SHA.
- **No commits unless told.** Do not run `git commit`, `git push` or `git tag` unless the user asks.

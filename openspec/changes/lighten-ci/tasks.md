# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Light CI

- [x] 1.1 [model:haiku] [after:-] Reduce CI to one Linux job, match `pnpm ci:local` to it, and add the build badge to the README; verify: `pnpm ci:local` and `pnpm verify` pass
- [ ] 1.2 [model:haiku] [after:1.1] Push the workflow; verify: the build run on `main` succeeds and the README badge reads "build passing"

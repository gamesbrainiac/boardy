# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Partial reports

- [x] 1.1 [model:sonnet] [after:-] Make each runner route filtered runs to a partial report: root cucumber (`reports/bdd-partial/cucumber-js.json`; detect `--tags`/`-t`, `--name`/`-n`, feature path args, `--dry-run`), playwright-bdd (`reports/partial-bdd.json`; detect `--grep`/`-g`/`--grep-invert`, file args, `--last-failed`, `--only-changed`), VS Code (`BOARDY_FEATURES_DIR` or a tags env → `reports/partial-bdd.json`), cucumber-jvm (`CUCUMBER_FEATURES` or `cucumber.filter.*` → `reports/partial-bdd.json`). Gitignore the partial paths; keep turbo outputs pointing only at full reports. Gherkin first: "Tagged run leaves full report intact", "Trace ignores partial reports"; verify: both pass, a tagged run in each runner leaves its full report byte-identical, and `pnpm verify` passes

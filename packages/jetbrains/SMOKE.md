# Manual smoke test: board preview in `runIde`

This checks the real JCEF preview (`JcefBoardBrowser`), which the headless tests cannot cover. It takes about 5 minutes and needs a desktop session.

## Steps

1. Build the renderer bundle from the repo root:

   ```sh
   pnpm --filter @boardy/renderer build
   ```

2. Start a sandbox IDE with the plugin. The first run downloads IntelliJ IDEA Community 2024.2, which takes a few minutes:

   ```sh
   cd packages/jetbrains
   ./gradlew runIde
   ```

3. In the sandbox IDE, open the repo root (`File > Open…`, then choose the `boardy` directory). Trust the project if you're asked.

4. Open `examples/minimal.board.md`.

## Expected results

- The editor opens in **split** layout, with the markdown source on the left and the board preview on the right.
- The preview shows a rendered kanban board titled **Plan**, with card **T-001 Draft the plan** in the _ready_ column and **T-002 Review the plan** in _backlog_. You should not see a blank panel or the raw markdown.
- Change `status: ready` on T-001 to `status: active`, without saving. Within about 300 ms, T-001 moves to the _active_ column.
- The toolbar buttons at the top right of the editor switch between editor-only, split and preview-only.

## Reporting

Report pass or fail for each expected result. On failure, include a screenshot and the sandbox `idea.log`, which is in `packages/jetbrains/build/idea-sandbox/*/log/idea.log`.

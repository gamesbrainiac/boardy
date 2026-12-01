# Design

## Context

This builds on the archived MVP. Frontmatter is parsed with the `yaml` Document API, and so far no CLI path writes it. Mutations re-parse from new lines and guarantee minimal diffs for task lines. `tools/trace` joins spec and Gherkin scenarios on (capability, name) and reads runner result reports.

## Goals / Non-Goals

**Goals:**
- Registry edits that touch only `agents` lines, whether the map is block-style or uses flow-style values (`a: { model: x }`, which `board:sync` emits).
- A literal check strict enough to have caught the three real drift incidents, and quiet enough to adopt without blanket waivers.

**Non-Goals:**
- General frontmatter editing. Semantic comparison of steps.

## Decisions

- **Line-level registry edit, not a Document re-stringify.** Re-stringifying the whole YAML document reflows formatting and comments elsewhere in the frontmatter. Instead, the mutation finds the `agents` key's line range from the Document's source ranges and edits only that range:
  - **Add:** insert one line `  <id>: { model: …, role: …, name: … }` (flow-style value, keys in canonical order), at the end of the map's range, with the map's own indent.
  - **Remove:** delete that entry's line range.
  - **No `agents` key:** insert an `agents:` block before the closing `---`.
  - **Flow-style top-level map** (`agents: { a: {...} }` on one line): rewrite that single line.

  After every edit the frontmatter is re-parsed and checked, and the edit is rejected if the YAML stops parsing. *Alternative:* Document `setIn` plus `toString`. Rejected because it reflows the whole frontmatter.
- **`agent remove` with references.** Exit 3 lists the referencing tasks. `--force` removes the entry and leaves the task `agent` values alone, so BD110 warnings then surface them. It never rewrites tasks.
- **Prefix.** `addTask` already takes `idPrefix`, and the CLI simply passes `--prefix`. `board:sync` sets `id_prefix: OPS` on boards it creates, which leaves existing boards untouched (the sync is add-only). It also registers `orchestrator: { role: orchestrator }`.
- **Literal classes and matching.** Each class has a regex:
  - backtick spans
  - `"…"` strings
  - task ids `\b[A-Z][A-Za-z0-9]*-\d+\b`
  - `\bBD\d{3}\b`
  - ISO-8601 UTC timestamps
  - `#[0-9a-fA-F]{3,8}\b`

  Bare numbers are excluded because they're too noisy ("8 real processes", "50ms"). Line numbers survive because the spec phrases them as literals elsewhere, and the T-007/line-42 incident is caught through `T-007`. A match is a case-sensitive substring anywhere in the Gherkin scenario: step text, docstrings, data tables, and the Background of its feature. Backtick spans are compared without the backticks. A `BDnnn name` pair counts as matched if the code matches. Drift warnings are raised only for the task-id, code and hex-colour classes, where a mismatch is meaningful.
- **Waivers.** A Gherkin comment line `# literal-waiver: <literal> — <reason>` inside the scenario. The reason must be at least 10 characters. Waivers are listed in the report so reviewers can see them.
- **Adoption.** `--literals` lands first as report-only (`--literals=report`). The audit fixes the existing features per capability. Then verify switches to enforcing. This avoids a red main branch mid-change.
- **Test layers.** Gherkin acceptance for every scenario: core under `@board-format`, CLI under `@cli`, trace under `@dev-workflow` with fixture repos. Unit tests cover YAML range editing (block, flow-value, flow-map, comments, CRLF) and the literal extractor.

## Risks / Trade-offs

- [YAML anchors or aliases in `agents`] → Unsupported for editing. The mutation refuses with `unsupported-yaml` rather than corrupting the file.
- [The audit turns up many real drifts] → Each one is fixed or waived with a reason. The audit tasks are split per capability so they run in parallel.
- [Literal check false positives on prose quotes] → Only quoted strings inside GIVEN/WHEN/THEN steps are extracted, never requirement prose.

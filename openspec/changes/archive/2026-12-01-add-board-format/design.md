# Design

## Context

`@boardy/core` is the single source of truth for the format. It's consumed by the Node CLI, the browser renderer, the VS Code webview, and the JetBrains JCEF webview, so it must be environment-neutral. Agents edit boards by hand as well as through tools, and the format's value depends on byte-exact round-trips and one-line diffs. See proposal.md.

## Goals / Non-Goals

**Goals:**
- Byte-exact round-trip and minimal-diff mutations.
- Deterministic derived states, because `now` is always injected and never read from a global clock.
- Browser-safe: no `node:*` imports, no `fs`, and no dependency on `Buffer`.
- Parse time under 5ms for a 500-task board on a laptop. This is checked by a benchmark, not by a gate.

**Non-Goals:**
- A general markdown AST. Task bodies stay opaque markdown text; only the Acceptance and Log sections are interpreted.
- A Kotlin or other-language parser. The JetBrains plugin reuses the JS bundle in JCEF.

## Decisions

- **Line-based concrete syntax tree (CST) over mdast/remark.** The document is held as an array of lines, each with its original terminator. Parsing produces spans (frontmatter, preamble, section headings, tasks → heading, field lines, body, acceptance items, log entries) that index into that array. Serialization concatenates the lines, so the round-trip is lossless by construction. Mutations edit, insert, or remove specific lines, so diffs are minimal by construction. *Alternative:* remark with position info. It normalizes on stringify, loses bytes, and is 10× larger.
- **YAML via `yaml` (eemeli/yaml) Document API.** It preserves comments and key order and gives source ranges, which we map to line numbers for diagnostics. Frontmatter mutations (rare; none in the MVP CLI) edit through the Document API and re-emit only the frontmatter lines.
- **Fenced code blocks are opaque.** The tokenizer tracks ``` and ~~~ fences, so `### T-1` inside a code block in a task body is not treated as a heading.
- **Pure functional API.** `parse(text, opts?) → Board`, `serialize(board) → string`, `derive(board, now) → Map<id, DerivedState>`, `validate(board, {now?}) → Diagnostic[]`, and mutations `setField`, `removeField`, `appendLog`, `toggleAcceptance`, `addTask` that return a new Board. Immutability makes the CLI's read-modify-write-under-lock straightforward.
- **Diagnostics registry.** `src/diagnostics.ts` defines every code once (code, name, severity, message template). The docs check walks this registry, so no code can go undocumented.
- **Conformance corpus.** `packages/core/corpus/*.board.md` with golden `*.model.json` and `*.diagnostics.json`. The corpus drives the Gherkin round-trip and schema scenarios plus a property-based test (fast-check) that generates boards and asserts that serializing the parsed board returns the original text.
- **ID generation.** It uses `id_prefix` plus (the highest existing numeric suffix for that prefix + 1), keeping the digit width of that highest existing id (`T-012` → `T-013`, `T-9` → `T-10`; never adds padding a board did not already use). Appended at end of file.
- **Build.** `tsc` emits ESM with `.d.ts`. An `esbuild --platform=browser` smoke bundle in tests fails if Node built-ins leak into the package.
- **Test layers.** Gherkin acceptance for every spec scenario, under `features/board-format/` and `features/board-validation/`. Vitest unit tests for the tokenizer, ID generation, and cycle detection. fast-check property tests for round-trip and minimal diff.

## Risks / Trade-offs

- [Agents write slightly off syntax, e.g. `Status: Doing`] → Keys are case-sensitive by spec. The validator emits BD042 with a "did you mean `status`?" hint, and agent instructions in docs show the canonical form.
- [Line-based parsing misreads exotic markdown such as setext headings or HTML blocks] → Only ATX `###` headings outside fences are significant, and the corpus covers HTML blocks and nested lists.
- [Lease timestamps depend on clocks across agents] → Leases are UTC ISO-8601 and staleness uses the caller's `now`. Clock skew under a minute is irrelevant at 30-minute leases.

# Conformance corpus

Shared golden input for `@boardy/core`. Every `*.board.md` here is parsed, serialized, validated and modelled by the unit tests, the Gherkin acceptance suite, and (later) the other tools that consume the format.

- `minimal` - frontmatter only.
- `full` - custom columns, agents registry, all task fields, Acceptance, Log, `##` sections, unknown and `x-` keys.
- `crlf` - CRLF line endings throughout.
- `no-final-newline` - last line has no terminator.
- `code-fence` - `### T-9` inside a fenced block that must not become a task.
- `html-block` - HTML blocks and nested lists in task bodies.

Do not reformat these files: bytes (line endings, trailing newline) are the point. Golden `*.model.json` and `*.diagnostics.json` files are added by later tasks.

# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Core and CLI

- [ ] 1.1 [model:sonnet] [after:-] Core registry `tokens` parsing, BD044, `setAgent` token preservation and key order, JSON model and schema, and the docs/diagnostics.md BD044 section. Gherkin first: "Token count parsed", "Token count kept on update", "Negative token count", "Non-numeric token count"; verify: scenarios pass, doc-check passes, and core coverage stays at 90/85
- [ ] 1.2 [model:sonnet] [after:1.1] `boardy agent usage <id> <tokens> [--set]` (transaction, exits 2 and 5, prints the total, JSON output and schema). Gherkin first: "Usage accumulates", "Usage set replaces", "Usage for unknown agent", "Invalid usage value"; verify: scenarios pass and the cli doc test passes with a docs/cli.md section

## 2. Renderer and docs

- [ ] 2.1 [model:sonnet] [after:1.1] Roster token figure (pure compact formatter with boundary unit tests, accessible name with the exact count). Gherkin first: "Compact token figure", "Exact count for assistive technology", "No usage recorded"; verify: scenarios pass and the axe and size checks stay green
- [ ] 2.2 [model:haiku] [after:1.2,2.1] docs/format.md (registry `tokens`), docs/agents.md (orchestrator usage recording, including the resume-increase rule), renderer README roster note; verify: doc-check passes and the documented commands run against a temp board

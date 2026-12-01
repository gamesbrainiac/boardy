# board-validation Specification

## Purpose

Defines how Boardy detects and reports problems in `.board.md` documents, using stable diagnostic codes, severities, and source positions that agents and editors can act on.

## Requirements

### Requirement: Diagnostic shape
Every diagnostic SHALL have a stable `code` (`BDnnn`), a kebab-case `name`, a `severity` (`error` or `warning`), a human-readable `message`, and a 1-based `line` and `column`. Codes BD001–BD099 SHALL be errors and BD100–BD199 SHALL be warnings.

#### Scenario: Diagnostic includes position
- **GIVEN** a board with an unknown status on line 14
- **WHEN** it is validated
- **THEN** the diagnostic has code BD021, severity error, and line 14

### Requirement: Partial parsing on errors
Validation errors SHALL NOT prevent parsing of unaffected tasks. Parsing SHALL return a model containing every task it could parse, plus all diagnostics. The only exceptions are BD001 and BD002, which yield no tasks.

#### Scenario: One bad task does not hide others
- **GIVEN** a board with three tasks where the second has no status
- **WHEN** it is parsed
- **THEN** the model contains all three tasks and one BD020 diagnostic

### Requirement: Duplicate task IDs
Two tasks with the same ID SHALL produce error `BD030 duplicate-id` on the second occurrence, referencing the first occurrence's line.

#### Scenario: Duplicate task IDs
- **GIVEN** two `### T-004` headings at lines 10 and 40
- **WHEN** the board is validated
- **THEN** error BD030 is reported at line 40, mentioning line 10

### Requirement: Dependency integrity
A `depends` entry referencing a nonexistent task SHALL produce error `BD031 unknown-dependency`. A dependency cycle SHALL produce error `BD032 dependency-cycle` listing the cycle path. A self-dependency counts as a cycle.

#### Scenario: Unknown dependency
- **GIVEN** T-002 depends on T-099, which does not exist
- **WHEN** the board is validated
- **THEN** error BD031 is reported on T-002's depends line

#### Scenario: Dependency cycle
- **GIVEN** T-001 depends on T-003, T-003 depends on T-002, and T-002 depends on T-001
- **WHEN** the board is validated
- **THEN** error BD032 is reported with path T-001 → T-003 → T-002 → T-001

### Requirement: Field value validation
Invalid field values SHALL produce errors: a malformed `lease`, `created`, or `updated` timestamp yields `BD040 invalid-timestamp`; an invalid `priority` yields `BD041 invalid-priority`; a malformed field line inside the field block yields `BD042 malformed-field`; and an invalid frontmatter `lease` duration yields `BD043 invalid-duration`.

#### Scenario: Invalid priority
- **GIVEN** a task with `priority: p1`
- **WHEN** the board is validated
- **THEN** error BD041 is reported listing low, medium, high, urgent

#### Scenario: Malformed lease timestamp
- **GIVEN** a task with `lease: tomorrow`
- **WHEN** the board is validated
- **THEN** error BD040 is reported on the lease line

### Requirement: Consistency warnings
Validation SHALL warn when: an agent id is not in a non-empty registry (`BD110 unknown-agent`); a column exceeds its `wip` limit (`BD111 wip-exceeded`); a task in an `active`-kind column has no agent (`BD112 active-unassigned`); a `lease` is present without an `agent` (`BD113 orphan-lease`); or a task depends on a cancelled task (`BD114 cancelled-dependency`).

#### Scenario: WIP limit exceeded
- **GIVEN** column doing with wip 2 containing three tasks
- **WHEN** the board is validated
- **THEN** warning BD111 is reported on the column definition line

#### Scenario: Active task without agent
- **GIVEN** a task with status doing and no agent
- **WHEN** the board is validated
- **THEN** warning BD112 is reported at the task heading

### Requirement: Diagnostic catalogue
Every diagnostic code SHALL be documented in `docs/diagnostics.md` with its meaning, an example, and the fix. Codes SHALL never be reused for a different meaning.

#### Scenario: Every emitted code is documented
- **GIVEN** the set of diagnostic codes the validator can emit
- **WHEN** the documentation check runs
- **THEN** each code has a section in `docs/diagnostics.md`

### Requirement: Token count validation
An agent `tokens` value that is not a non-negative integer SHALL produce error `BD044 invalid-token-count` at that entry's line.

#### Scenario: Negative token count
- **GIVEN** `agents: { haiku-1: { tokens: -5 } }`
- **WHEN** the board is validated
- **THEN** error BD044 is reported at that entry's line

#### Scenario: Non-numeric token count
- **GIVEN** `agents: { haiku-1: { tokens: lots } }`
- **WHEN** the board is validated
- **THEN** error BD044 is reported at that entry's line

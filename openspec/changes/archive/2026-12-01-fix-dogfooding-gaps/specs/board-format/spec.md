# Spec Delta

## ADDED Requirements

### Requirement: Agent registry mutations
The core SHALL provide mutations that add or update an agent entry `{ model?, role?, name? }` and that remove an agent entry. Only lines belonging to the `agents` map in the frontmatter SHALL change; every other line SHALL stay byte-identical. Agent ids SHALL be validated against `[a-z0-9][a-z0-9_-]*` before writing.

#### Scenario: Add agent to block-style registry
- **GIVEN** a board whose frontmatter has a block-style `agents` map with entry `backend-1`
- **WHEN** agent `qa-1` with model `haiku` is added
- **THEN** exactly one line is inserted inside the `agents` map, and every line outside it is unchanged

#### Scenario: Add agent when no registry exists
- **GIVEN** a board whose frontmatter has no `agents` key
- **WHEN** agent `qa-1` is added
- **THEN** an `agents` map containing `qa-1` is added before the closing `---`, and the task body lines are unchanged

#### Scenario: Remove agent
- **GIVEN** a registry with agents `a` and `b`
- **WHEN** agent `b` is removed
- **THEN** the registry contains only `a`, and lines outside the `agents` map are unchanged

#### Scenario: Invalid agent id rejected by mutation
- **WHEN** agent `Bad Id` is added
- **THEN** the mutation fails with error code `invalid-agent-id` and the board is unchanged

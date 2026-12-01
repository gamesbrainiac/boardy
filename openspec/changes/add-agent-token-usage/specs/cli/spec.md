# Spec Delta

## ADDED Requirements

### Requirement: Agent usage command
`boardy agent usage <id> <tokens>` SHALL add `<tokens>` to the agent's recorded count, treating a missing count as 0. With `--set`, it SHALL replace the count. The command SHALL use the standard transaction, print the new total, exit 5 for an unregistered agent, and exit 2 for a value that is not a non-negative integer.

#### Scenario: Usage accumulates
- **GIVEN** agent `sonnet-1` registered with tokens 1000
- **WHEN** `boardy agent usage sonnet-1 250 --agent orchestrator` runs
- **THEN** it prints 1250 and `sonnet-1` has tokens 1250

#### Scenario: Usage set replaces
- **GIVEN** agent `sonnet-1` registered with tokens 1000
- **WHEN** `boardy agent usage sonnet-1 40 --set --agent orchestrator` runs
- **THEN** `sonnet-1` has tokens 40

#### Scenario: Usage for unknown agent
- **WHEN** `boardy agent usage ghost-1 10 --agent orchestrator` runs
- **THEN** it exits 5 and the file is unchanged

#### Scenario: Invalid usage value
- **WHEN** `boardy agent usage sonnet-1 -3 --agent orchestrator` runs
- **THEN** it exits 2 and the file is unchanged

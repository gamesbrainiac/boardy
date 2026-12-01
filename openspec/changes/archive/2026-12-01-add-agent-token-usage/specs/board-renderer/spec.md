# Spec Delta

## ADDED Requirements

### Requirement: Roster token usage
Each roster entry whose agent has a recorded `tokens` count SHALL show it in compact form, followed by "tokens":
- under 1,000: the exact number;
- under 1,000,000: thousands to one decimal place with a `k`, with a trailing `.0` dropped;
- otherwise: millions to one decimal place with an `M`, with a trailing `.0` dropped.

The exact count SHALL appear in the entry's accessible name. Entries with no recorded count SHALL show no token figure.

#### Scenario: Compact token figure
- **GIVEN** agents `haiku-1` with tokens 950, `sonnet-1` with tokens 12340, and `opus-1` with tokens 1834221
- **WHEN** the roster renders
- **THEN** they show "950 tokens", "12.3k tokens", and "1.8M tokens"

#### Scenario: Exact count for assistive technology
- **GIVEN** agent `opus-1` with tokens 1834221
- **WHEN** the roster renders
- **THEN** the `opus-1` entry's accessible name includes "1,834,221 tokens"

#### Scenario: No usage recorded
- **GIVEN** agent `orchestrator` with no tokens field
- **WHEN** the roster renders
- **THEN** the `orchestrator` entry shows no token figure

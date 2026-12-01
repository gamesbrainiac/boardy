# Spec Delta

## ADDED Requirements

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

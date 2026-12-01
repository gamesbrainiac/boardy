# Spec Delta

## ADDED Requirements

### Requirement: Agent token count
An agent registry entry MAY include `tokens`, a non-negative integer count of tokens that agent has spent. Registry edits SHALL write it after `model`, `role`, and `name`, and SHALL preserve it when other fields of the entry are updated.

#### Scenario: Token count parsed
- **GIVEN** `agents: { sonnet-1: { model: sonnet, tokens: 1834221 } }`
- **WHEN** the board is parsed
- **THEN** agent `sonnet-1` has tokens 1834221

#### Scenario: Token count kept on update
- **GIVEN** `agents: { sonnet-1: { model: sonnet, tokens: 500 } }`
- **WHEN** agent `sonnet-1` is updated with role `implementation`
- **THEN** its entry is `sonnet-1: { model: sonnet, role: implementation, tokens: 500 }`

# Spec Delta

## ADDED Requirements

### Requirement: Transition log vocabulary
These Log messages SHALL denote state transitions: `added by <agent>`, `claimed`, `claimed (reclaimed from <agent>)`, `sent to review`, `done`, `moved to <column-id>`, and `released`. Matching SHALL be exact and case-sensitive. Any other Log message is narration and SHALL NOT change reconstructed state.

#### Scenario: Narration ignored
- **GIVEN** a task whose Log contains `heartbeat` and `red: tests fail` and no transition messages
- **WHEN** its history is reconstructed
- **THEN** it has no transition events

#### Scenario: Moved to column
- **GIVEN** a task Log line `- 2026-11-30T21:10:00Z a: moved to qa`
- **WHEN** its history is reconstructed
- **THEN** it has one event of kind `move` with column `qa` at 2026-11-30T21:10:00Z by agent `a`

### Requirement: Task history reconstruction
The core SHALL derive a board's history as events `{ timestamp, taskId, agent, kind, column? }`, with kind one of added, claimed, review, done, move or released. Events SHALL be ordered by timestamp; equal timestamps SHALL be ordered so a task's events come after those of the tasks it depends on, then by Log line order, then by task file order. A task with no transition events SHALL be reported as having unknown history.

#### Scenario: History from transition log
- **GIVEN** T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`
- **WHEN** the board history is reconstructed
- **THEN** the events are claimed at 2026-11-30T21:00:00Z by `a`, then done at 2026-11-30T22:00:00Z by `a`

#### Scenario: Events ordered across tasks
- **GIVEN** T-002 claimed at 2026-11-30T20:00:00Z and T-001 claimed at 2026-11-30T21:00:00Z
- **WHEN** the board history is reconstructed
- **THEN** the T-002 event comes before the T-001 event

#### Scenario: Equal timestamps follow dependencies
- **GIVEN** T-002 listed before T-001 in the file, T-002 depending on T-001, and both with `done` at 2026-11-30T23:00:00Z
- **WHEN** the board history is reconstructed
- **THEN** the T-001 event comes before the T-002 event

#### Scenario: Task without history
- **GIVEN** T-003 in a done-kind column with no Log section
- **WHEN** the board history is reconstructed
- **THEN** T-003 is reported as having unknown history

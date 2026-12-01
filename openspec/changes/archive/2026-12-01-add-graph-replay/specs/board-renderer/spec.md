# Spec Delta

## ADDED Requirements

### Requirement: Graph replay mode
The graph view SHALL offer a "Replay" control that enters replay mode, and an "Exit replay" control that returns to the live state. In replay mode the graph and the header counts SHALL show the board as of the current step, and the header SHALL be labelled "Replaying". Before the first event, tasks with known history are "not started", and tasks with unknown history are shown as done and labelled "finished before history began".

#### Scenario: Replay starts before history
- **GIVEN** T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`, and T-002 done with no Log section
- **WHEN** the user activates "Replay" in the graph view
- **THEN** T-001 is shown as not started and T-002 is shown as done with the label "finished before history began"

#### Scenario: Header follows replay
- **GIVEN** replay mode at the step where T-001 is claimed by `a`, while T-001 is done on the live board
- **WHEN** the header renders
- **THEN** the header counts show 1 claimed and 0 done for T-001's state, and the header is labelled "Replaying"

#### Scenario: Exit returns to live
- **GIVEN** replay mode at its first step
- **WHEN** the user activates "Exit replay"
- **THEN** the graph shows the live states again and the replay controls are hidden

### Requirement: Replay stepping
Each step SHALL apply exactly one history event. A readout SHALL show the step number, the event's timestamp, and a description such as "T-001 claimed by a". The node states and the critical path SHALL be recomputed from the replayed states at every step. Stepping back SHALL undo exactly one event.

#### Scenario: Stepping applies transitions
- **GIVEN** replay mode for T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`
- **WHEN** the user steps forward once
- **THEN** T-001 is shown as claimed by `a` and the readout shows 2026-11-30T21:00:00Z and "T-001 claimed by a"

#### Scenario: Step back undoes one event
- **GIVEN** replay mode at the step after T-001 is done
- **WHEN** the user steps back once
- **THEN** T-001 is shown as claimed again

#### Scenario: Critical path follows replay
- **GIVEN** chain T-001 → T-002 → T-003 where each task has a `claimed` then `done` history in that order
- **WHEN** replay reaches the step where T-001 is done
- **THEN** only T-002 and T-003 are marked as on the critical path

### Requirement: Replay playback
Play SHALL advance one step every 600 ms at 1×, 300 ms at 2×, and 150 ms at 4×. Playback SHALL pause automatically at the last step. A scrubber SHALL jump to any step. Space SHALL toggle play, and ArrowLeft and ArrowRight SHALL step, when the replay controls have focus. Under `prefers-reduced-motion: reduce`, node state changes SHALL NOT animate, but playback SHALL still advance.

#### Scenario: Play advances at speed
- **GIVEN** replay mode at step 0 of a history with 10 events and speed 2×
- **WHEN** the user plays and 900 ms elapse
- **THEN** the readout shows step 3

#### Scenario: Play stops at the end
- **GIVEN** replay mode with 2 events, playing at 4×
- **WHEN** 1000 ms elapse
- **THEN** the replay is paused at step 2

#### Scenario: Scrubber jumps to a step
- **GIVEN** replay mode with 10 events
- **WHEN** the user moves the scrubber to step 7
- **THEN** the readout shows step 7 and the graph shows the state after 7 events

#### Scenario: Keyboard controls replay
- **GIVEN** replay mode with focus on the replay controls
- **WHEN** the user presses Space and then ArrowRight
- **THEN** playback starts, and the ArrowRight press advances one step

#### Scenario: Reduced motion disables replay animation
- **GIVEN** the page reports `prefers-reduced-motion: reduce`
- **WHEN** a replay step changes a node's state
- **THEN** the node has no CSS transition duration

@board-renderer
Feature: Graph replay
  The graph view can replay the board's history step by step, with playback, a scrubber and keyboard controls.

  Scenario: Replay starts before history
    Given T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`, and T-002 done with no Log section
    When the user activates "Replay" in the graph view
    Then T-001 is shown as not started and T-002 is shown as done with the label "finished before history began"

  Scenario: Header follows replay
    Given replay mode at the step where T-001 is claimed by `a`, while T-001 is done on the live board
    When the header renders
    Then the header counts show 1 claimed and 0 done for T-001's state, and the header is labelled "Replaying"

  Scenario: Exit returns to live
    Given replay mode at its first step
    When the user activates "Exit replay"
    Then the graph shows the live states again and the replay controls are hidden

  Scenario: Stepping applies transitions
    Given replay mode for T-001 with Log lines `- 2026-11-30T21:00:00Z a: claimed` and `- 2026-11-30T22:00:00Z a: done`
    When the user steps forward once
    Then T-001 is shown as claimed by `a` and the readout shows 2026-11-30T21:00:00Z and "T-001 claimed by a"

  Scenario: Step back undoes one event
    Given replay mode at the step after T-001 is done
    When the user steps back once
    Then T-001 is shown as claimed again

  Scenario: Critical path follows replay
    Given chain T-001 → T-002 → T-003 where each task has a `claimed` then `done` history in that order
    When replay reaches the step where T-001 is done
    Then only T-002 and T-003 are marked as on the critical path

  Scenario: Play advances at speed
    Given replay mode at step 0 of a history with 10 events and speed 2×
    When the user plays and 900 ms elapse
    Then the readout shows step 3

  Scenario: Play stops at the end
    Given replay mode with 2 events, playing at 4×
    When 1000 ms elapse
    Then the replay is paused at step 2

  Scenario: Scrubber jumps to a step
    Given replay mode with 10 events
    When the user moves the scrubber to step 7
    Then the readout shows step 7 and the graph shows the state after 7 events

  Scenario: Keyboard controls replay
    Given replay mode with focus on the replay controls
    When the user presses Space and then ArrowRight
    Then playback starts, and the ArrowRight press advances one step

  Scenario: Reduced motion disables replay animation
    Given the page reports `prefers-reduced-motion: reduce`
    When a replay step changes a node's state
    Then the node has no CSS transition duration

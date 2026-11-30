@board-renderer
Feature: Periodic re-derivation
  Without an injected clock the component recomputes derived states on its own.

  Scenario: Lease expires while idle
    Given a board whose task T-001 has lease 2026-11-30T21:00:00Z, rendered at 2026-11-30T20:59:50Z as claimed
    When the clock advances 40 seconds with no new input
    Then the card T-001 shows "stale"

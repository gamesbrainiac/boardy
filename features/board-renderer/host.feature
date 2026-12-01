@board-renderer
Feature: Host protocol
  The IIFE bundle lets hosts update the board and receive reveal requests.

  Scenario: Update via global function
    Given a page with the IIFE bundle and a rendered board with 3 tasks
    When the host calls window.boardy.update with a board containing 4 tasks
    Then 4 task cards are rendered

  Scenario: Update via postMessage
    Given a page with the IIFE bundle and a rendered board with 3 tasks
    When the window receives message { type: "boardy/update", text } with a board containing 4 tasks
    Then 4 task cards are rendered

  Scenario: Unrelated message ignored
    Given a page with the IIFE bundle and a rendered board with 3 tasks
    When the window receives message { type: "other", text: "x" }
    Then the rendered board is unchanged

  Scenario: Reveal event emitted
    Given a page with the IIFE bundle and task T-003 whose heading is on line 22
    When the user activates the reveal action of T-003
    Then a boardy-reveal event is dispatched with taskId "T-003" and line 22
    And the host receives a boardy/reveal message with taskId "T-003" and line 22

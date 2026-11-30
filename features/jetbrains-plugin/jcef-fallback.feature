@jetbrains-plugin
Feature: Fallback
  When JCEF is unsupported the board opens as plain text with an explanation.

  Scenario: JCEF unsupported
    Given an IDE runtime where JCEF is unsupported
    When a user opens `plan.board.md`
    Then the text editor opens with a notification saying the board preview is unavailable

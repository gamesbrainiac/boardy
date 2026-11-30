@board-renderer
Feature: Bundle size budget
  The renderer IIFE bundle and CSS must stay within the gzipped size budget so every host stays small.

  Scenario: Budget exceeded fails verify
    Given an oversized bundle fixture of 95 KB
    When the size check runs
    Then it exits with code 1
    And the output reports the size "95.0 KB"
    And the output names the budget "90 KB"

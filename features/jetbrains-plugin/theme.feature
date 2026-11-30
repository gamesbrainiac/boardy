@jetbrains-plugin
Feature: Theme integration
  The preview takes its colours from the IDE look-and-feel and follows theme switches without reloading.

  Scenario: Theme switch
    Given an open board preview in a light theme
    When the user switches the IDE to a dark theme
    Then the renderer receives the dark theme's colour variables and the board stays open with its state intact

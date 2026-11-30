@jetbrains-plugin
Feature: No network access
  The preview only loads the plugin's bundled resources; every other request is blocked.

  Scenario: External request blocked
    When content in the preview attempts to load `https://example.com/x.js`
    Then the request is cancelled and never reaches the network

@jetbrains-plugin @ci-only
Feature: Platform compatibility
  The plugin installs and runs on all IntelliJ Platform-based IDEs from 2024.2 onwards.

  Scenario: Plugin Verifier passes
    When the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
    Then it reports no compatibility problems

@jetbrains-plugin
Feature: Gradle build hygiene
  The plugin's Gradle build stays buildable on the next major Gradle version.

  Scenario: No Gradle deprecations
    When `./gradlew buildPlugin` runs
    Then the Gradle problems report contains no entries in the `Deprecation` category

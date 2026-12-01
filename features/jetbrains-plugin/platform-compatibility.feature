@jetbrains-plugin
Feature: Platform compatibility
  The plugin installs and runs on all IntelliJ Platform-based IDEs from 2024.2 onwards.
  It uses no deprecated or scheduled-for-removal platform or bundled-library APIs, and
  verifyPlugin fails if any appear.

  @ci-only
  Scenario: Plugin Verifier passes
    When the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
    Then it reports no compatibility problems

  @ci-only
  Scenario: No deprecated API usage
    When the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
    Then its `deprecated-usages.txt` report is empty for both IDEs

  Scenario: Deprecated usage fails verification
    Given the verifier is configured with failure levels including `DEPRECATED_API_USAGES` and `SCHEDULED_FOR_REMOVAL_API_USAGES`
    When a plugin build that calls `JBCefJSQuery.create(JBCefBrowser)` is verified
    Then `verifyPlugin` fails

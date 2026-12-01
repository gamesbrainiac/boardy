# Spec Delta

## MODIFIED Requirements

### Requirement: Platform compatibility
The plugin SHALL install and run on all IntelliJ Platform-based IDEs from version 2024.2 onwards. It SHALL depend only on the core platform module, and treat the Markdown plugin as an optional dependency. It SHALL use no deprecated or scheduled-for-removal platform or bundled-library APIs, and `verifyPlugin` SHALL fail if any appear.

#### Scenario: Plugin Verifier passes
- **WHEN** the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
- **THEN** it reports no compatibility problems

#### Scenario: No deprecated API usage
- **WHEN** the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release
- **THEN** its `deprecated-usages.txt` report is empty for both IDEs

#### Scenario: Deprecated usage fails verification
- **GIVEN** the verifier is configured with failure levels including `DEPRECATED_API_USAGES` and `SCHEDULED_FOR_REMOVAL_API_USAGES`
- **WHEN** a plugin build that calls `JBCefJSQuery.create(JBCefBrowser)` is verified
- **THEN** `verifyPlugin` fails

## ADDED Requirements

### Requirement: Gradle build hygiene
The plugin's Gradle build SHALL emit no deprecation problems, so that it stays buildable on the next major Gradle version.

#### Scenario: No Gradle deprecations
- **WHEN** `./gradlew buildPlugin` runs
- **THEN** the Gradle problems report contains no entries in the `Deprecation` category

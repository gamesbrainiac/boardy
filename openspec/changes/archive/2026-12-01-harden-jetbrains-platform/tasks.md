# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Build and platform hygiene

- [x] 1.1 [model:haiku] [after:-] Migrate `build.gradle.kts` off the `by tasks.registering` delegates. Gherkin first: "No Gradle deprecations" (cucumber-jvm step parses `build/reports/problems/problems-report.html`); verify: `./gradlew buildPlugin` then `pnpm --filter boardy-jetbrains test` shows the scenario passing in reports/bdd.json
- [x] 1.2 [model:opus] [after:1.1] Replace `JBCefJSQuery.create(JBCefBrowser)` with the `JBCefBrowserBase` overload and remove `JsonReader.setLenient` from `RevealMessageParser` (strict parsing preserved, all parser unit tests green). Set the verifier failure levels per the design. Gherkin first: "No deprecated API usage", "Deprecated usage fails verification" (unit-level check of the configured failure levels), keeping "Plugin Verifier passes" green; verify: `pnpm --filter boardy-jetbrains verify-plugin` passes with empty `deprecated-usages.txt` for both IDEs and all JetBrains scenarios pass

## Workflow follow-up

- Run `pnpm trace --strict --literals --results --change harden-jetbrains-platform`, then archive.

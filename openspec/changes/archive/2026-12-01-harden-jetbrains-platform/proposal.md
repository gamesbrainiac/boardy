# Proposal

## Why

The IntelliJ Plugin Verifier reports the plugin as compatible, but it also flags three problems. Nothing currently gates on them:

- `JBCefJSQuery.create(JBCefBrowser)` is deprecated and scheduled for removal. It's used by the reveal bridge, so removing it would break click-to-reveal in a future IDE.
- Gson `JsonReader.setLenient` is deprecated. It's used by the strict reveal-message parser.
- Gradle 10 will remove the `by tasks.registering` delegate syntax in `build.gradle.kts`.

Fixing these now, before anyone installs the plugin, is cheap. A gate keeps them from coming back.

## What Changes

- Replace both deprecated platform and library calls with APIs that exist in 2024.2 and aren't deprecated in the latest release.
- Migrate the Gradle build script off the delegate syntax.
- **Tighten** the Platform compatibility requirement. The verifier must report no compatibility problems, no deprecated API usages, and no scheduled-for-removal usages, and `verifyPlugin` fails on any of them.
- Add a build-hygiene requirement: the Gradle build emits no deprecation problems.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `jetbrains-plugin`: the Platform compatibility requirement is modified, and a Gradle build hygiene requirement is added.

## Impact

`packages/jetbrains` only: `build.gradle.kts`, `JcefBoardBrowser`, `RevealMessageParser`, and the verifier configuration. The step definitions for the compatibility scenarios change too.

## Out of scope

- Raising `sinceBuild` above 242.
- Gradle or IntelliJ Platform Gradle Plugin version upgrades beyond what the fixes need.
- VS Code engine or API deprecations.

# Design

## Context

There are three flagged usages:
- `JcefBoardBrowser` calls `JBCefJSQuery.create(JBCefBrowser)`.
- `RevealMessageParser.parse` calls `JsonReader.setLenient`.
- `build.gradle.kts` registers `checkRendererBundle` and `copyRendererBundle` with `by tasks.registering`.

The verifier currently runs with default failure levels. The existing "Plugin Verifier passes" scenario reads the verifier's report files, and it skips locally when they are missing or stale.

## Goals / Non-Goals

**Goals:** zero deprecated or scheduled-for-removal usages on both 242 and the latest release, enforced by the build. Zero Gradle deprecation problems.

**Non-Goals:** changing the plugin's behaviour.

## Decisions

- **JBCefJSQuery.** Use the `create(JBCefBrowserBase)` overload, which `JBCefBrowser` extends, through an explicit up-cast. Check that the overload exists in 242 and isn't deprecated in 253 by running the verifier on both, not by assuming.
- **Gson leniency.** The parser wants *strict* JSON. `setStrictness(Strictness.STRICT)` needs Gson 2.11, and the 242 platform may bundle an older version. The preferred fix is to avoid the deprecated reader API altogether by parsing with `JsonParser.parseString` inside the existing strict shape validator, which already rejects anything outside `{type, taskId, line, uri?}`. A size cap applies before parsing, and the existing malformed-message unit tests must stay green. If `JsonParser`'s own leniency accepts inputs the shape validator would miss, such as trailing data, add an explicit check. *Alternative:* bundle our own Gson. Rejected, because it would add a dependency.
- **Gradle.** Change `val x by tasks.registering(T::class) { }` to `val x = tasks.register<T>("x") { }`.
- **Gates.** Set `pluginVerification.failureLevel` to include `COMPATIBILITY_PROBLEMS`, `DEPRECATED_API_USAGES`, `SCHEDULED_FOR_REMOVAL_API_USAGES`, `INTERNAL_API_USAGES` and `OVERRIDE_ONLY_API_USAGES`.
- **Test layer.** "No deprecated API usage" reads `deprecated-usages.txt` the same way the existing verifier scenario reads its reports. "Deprecated usage fails verification" is a unit-level check that the configured failure levels contain the two categories, so it never builds a deliberately broken plugin. "No Gradle deprecations" reads `build/reports/problems/problems-report.html`, which embeds its problems as JSON, and asserts that no `Deprecation` entries exist. All three are cucumber-jvm scenarios tagged `@jetbrains-plugin`.

## Risks / Trade-offs

- [Stricter failure levels break the build on a future IDE release that deprecates something we use] → That's the intended signal. CI catches it before users do.
- [The problems report format changes across Gradle versions] → The step parses defensively and fails loudly with a clear message when the format isn't recognised.

## Addendum (implementation)

- **Gson.** Kept the default `JsonReader`, which is strict once `setLenient` is gone, instead of `JsonParser.parseString`. That API parses leniently and silently drops duplicate keys, so it would have weakened the parser. Added tests for trailing garbage, single quotes, unquoted keys, NaN and comments.
- **Gradle problems report.** Gradle writes `problems-report.html` only when problems exist. The "No Gradle deprecations" step therefore treats a missing report as clean, provided the plugin zip from the same build exists.
- **instrumentCode.** Disabled through `intellijPlatform { instrumentCode = false }`, since the plugin is Kotlin-only. Existing checkouts should run `./gradlew clean` once to drop the stale `build/instrumented` output.

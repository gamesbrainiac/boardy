# Design

## Context

The look was chosen from three mockups: a dark page that matches the renderer's own dark mode, with the mascot wired into a task graph.

## Decisions

- **Small generator, no site framework.** `tools/site` is a TypeScript CLI like the other tools. It renders `docs/*.md` with `marked` into a shared layout. A framework would add far more dependencies than five pages justify.
- **Relative URLs everywhere.** The site is served from a sub-path, so no page may assume its own origin or base path.
- **GitHub-compatible heading ids.** Existing links such as `cli.md#installation` keep working on both GitHub and the site.
- **Links out of `docs/` go to GitHub.** Those files have no page on the site.
- **Self-hosted fonts.** Red Hat Display and JetBrains Mono ship with the site, so a visit makes no third-party request.
- **Works without JavaScript.** Tabs and the copy button are enhancements. Without scripts, every panel is visible.
- **Not part of `turbo run build`.** Turbo ignores markdown inputs, which would serve stale pages from its cache. The Gherkin scenarios build the real `docs/` instead, so `pnpm verify` still catches a broken site.

## Test layer

Gherkin acceptance tests run the CLI against the repository's docs and against fixture docs. Unit tests cover heading ids.

# Proposal

## Why

Boardy is on npm but has no home page. People who find it have to read the README on GitHub, and the documentation is only readable as repository files.

## What Changes

- A static website for GitHub Pages: a landing page (features, setup, documentation, FAQ) and one page per file in `docs/`, all in the same dark style.
- A mascot, Boardy, drawn as inline SVG with one mood per task state.
- `pnpm site` builds the site into `tools/site/dist`. The markdown in `docs/` stays the only copy of the documentation.
- The build fails when a documentation link points at a page or heading that does not exist.
- A GitHub Actions workflow builds and deploys the site on every push to `main`.

## Capabilities

### New Capabilities

- `website`: the generated landing page and documentation pages.

### Modified Capabilities

None.

## Out of scope

- Search, versioned documentation and translations.
- A light theme.
- Analytics or any other third-party request.
- A custom domain for this project.

## Impact

- New workspace package `tools/site`, with `marked` and two self-hosted font packages as dependencies.
- New workflow `.github/workflows/pages.yml`.

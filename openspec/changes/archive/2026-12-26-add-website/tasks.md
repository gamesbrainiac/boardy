# Tasks

Task line format: `N.M [model:tier] [after:deps] description; verify: check`.

## 1. Website

- [x] 1.1 [model:opus] [after:-] Add `tools/site`: the documentation generator, link checking, landing page, mascot and shared dark layout from the chosen mockup, with the `website` Gherkin scenarios first; verify: `pnpm gherkin --tags "@website"` passes, the pages are checked in a browser at desktop and phone widths, and `pnpm verify` passes
- [x] 1.2 [model:haiku] [after:1.1] Add `.github/workflows/pages.yml` to build and deploy the site on push to `main`, and document `pnpm site` in `CONTRIBUTING.md`; verify: `pnpm pin-check` passes
- [x] 1.3 [model:haiku] [after:1.2] Enable GitHub Pages with the workflow as its source and deploy; verify: the live landing page and a documentation page return 200
- [x] 1.4 [model:opus] [after:1.3] Add an animated recording of graph replay to the landing page, with a pause button and a still image for reduced motion; verify: `pnpm gherkin --tags "@website"` and `pnpm verify` pass

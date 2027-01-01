# website Specification

## Purpose

Defines the project website on GitHub Pages: the landing page, the documentation pages generated from `docs/`, the shared footer, and the rule that every asset is served from the site itself.

## Requirements

### Requirement: Landing page
The site build SHALL produce `index.html` with setup instructions and a link to every documentation page.

#### Scenario: Landing page links to setup and docs
- **GIVEN** the repository's own `docs` directory
- **WHEN** the site is built
- **THEN** `index.html` has a section with id `setup` that contains `npm install --global @agentboardy/cli`
- **AND** `index.html` links to `docs/format.html`, `docs/cli.html`, `docs/agents.html` and `docs/diagnostics.html`

### Requirement: Replay animation
The landing page SHALL show an animated recording of graph replay. Visitors who prefer reduced motion SHALL get a still image instead.

#### Scenario: Landing page shows graph replay
- **GIVEN** the repository's own `docs` directory
- **WHEN** the site is built
- **THEN** `index.html` has a section with id `replay` that contains `assets/images/replay.gif`
- **AND** `index.html` offers `assets/images/replay.png` to visitors who prefer reduced motion

### Requirement: Documentation pages
The site build SHALL produce one page under `docs/` for each markdown file in the documentation directory. Heading ids SHALL match the ones GitHub generates. Links between documentation files SHALL point at the generated pages, and links to other repository files SHALL point at GitHub.

#### Scenario: Markdown file becomes a page
- **GIVEN** a documentation file `guide.md` with the heading "Board discovery"
- **WHEN** the site is built
- **THEN** `docs/guide.html` has a heading with id `board-discovery`

#### Scenario: Link to another doc
- **GIVEN** a documentation file `guide.md` that links to `cli.md#installation`
- **WHEN** the site is built
- **THEN** `docs/guide.html` links to `cli.html#installation`

#### Scenario: Link to a file outside the docs
- **GIVEN** a documentation file `guide.md` that links to `../packages/cli/README.md`
- **WHEN** the site is built
- **THEN** `docs/guide.html` links to `https://github.com/gamesbrainiac/boardy/blob/main/packages/cli/README.md`

#### Scenario: Broken doc link fails the build
- **GIVEN** a documentation file `guide.md` that links to `cli.md#missing-section`
- **WHEN** the site is built
- **THEN** the build exits non-zero
- **AND** the error names `guide.md` and `cli.md#missing-section`

### Requirement: Shared footer
Every page SHALL have a footer link labelled "About me" to `https://nafiulis.me/pages/about-me.html`.

#### Scenario: About me link on every page
- **GIVEN** the repository's own `docs` directory
- **WHEN** the site is built
- **THEN** the footer of every page links "About me" to `https://nafiulis.me/pages/about-me.html`

### Requirement: Self-contained site
Pages SHALL load styles, scripts, fonts and images only from the site itself, using relative URLs.

#### Scenario: No third-party or missing assets
- **GIVEN** the repository's own `docs` directory
- **WHEN** the site is built
- **THEN** every stylesheet, script, font and image is a relative URL to a file in the build output

### Requirement: Agent skill on the landing page
The landing page SHALL present the Boardy agent skill in the first section below the hero, with the command that installs it. The hero and the header navigation of every page SHALL link to that section.

#### Scenario: Landing page presents the agent skill
- **GIVEN** the repository's own `docs` directory
- **WHEN** the site is built
- **THEN** `index.html` has a section with id `skill` that contains `npx skills add gamesbrainiac/boardy --skill boardy`
- **AND** the section `skill` is the first section in `index.html`
- **AND** the hero of `index.html` links to `#skill`
- **AND** the header of every page links "Skill" to the section `skill`

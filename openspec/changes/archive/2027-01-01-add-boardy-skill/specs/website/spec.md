## ADDED Requirements

### Requirement: Agent skill on the landing page
The landing page SHALL present the Boardy agent skill in the first section below the hero, with the command that installs it. The hero and the header navigation of every page SHALL link to that section.

#### Scenario: Landing page presents the agent skill
- **GIVEN** the repository's own `docs` directory
- **WHEN** the site is built
- **THEN** `index.html` has a section with id `skill` that contains `npx skills add gamesbrainiac/boardy --skill boardy`
- **AND** the section `skill` is the first section in `index.html`
- **AND** the hero of `index.html` links to `#skill`
- **AND** the header of every page links "Skill" to the section `skill`

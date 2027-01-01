@website
Feature: Project website
  The website is generated from the landing page template and the markdown files in docs/.

  Scenario: Landing page links to setup and docs
    Given the repository's own "docs" directory
    When the site is built
    Then "index.html" has a section with id "setup" that contains "npm install --global @agentboardy/cli"
    And "index.html" links to "docs/format.html"
    And "index.html" links to "docs/cli.html"
    And "index.html" links to "docs/agents.html"
    And "index.html" links to "docs/diagnostics.html"

  Scenario: Landing page presents the agent skill
    Given the repository's own "docs" directory
    When the site is built
    Then "index.html" has a section with id "skill" that contains "npx skills add gamesbrainiac/boardy --skill boardy"
    And the section "skill" is the first section in "index.html"
    And the hero of "index.html" links to "#skill"
    And the header of every page links "Skill" to the section "skill"

  Scenario: Landing page shows graph replay
    Given the repository's own "docs" directory
    When the site is built
    Then "index.html" has a section with id "replay" that contains "assets/images/replay.gif"
    And "index.html" offers "assets/images/replay.png" to visitors who prefer reduced motion

  Scenario: Markdown file becomes a page
    Given a documentation file "guide.md" with the heading "Board discovery"
    When the site is built
    Then "docs/guide.html" has a heading with id "board-discovery"

  Scenario: Link to another doc
    Given a documentation file "guide.md" that links to "cli.md#installation"
    When the site is built
    Then "docs/guide.html" links to "cli.html#installation"

  Scenario: Link to a file outside the docs
    Given a documentation file "guide.md" that links to "../packages/cli/README.md"
    When the site is built
    Then "docs/guide.html" links to "https://github.com/gamesbrainiac/boardy/blob/main/packages/cli/README.md"

  Scenario: Broken doc link fails the build
    Given a documentation file "guide.md" that links to "cli.md#missing-section"
    When the site is built
    Then the site build exits non-zero
    And the site build error names "guide.md" and "cli.md#missing-section"

  Scenario: About me link on every page
    Given the repository's own "docs" directory
    When the site is built
    Then the footer of every page links "About me" to "https://nafiulis.me/pages/about-me.html"

  Scenario: No third-party or missing assets
    Given the repository's own "docs" directory
    When the site is built
    Then every stylesheet, script, font and image is a relative URL to a file in the build output

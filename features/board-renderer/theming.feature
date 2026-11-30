@board-renderer
Feature: Theming
  Colors, fonts and spacing come from --boardy-* tokens with light and dark defaults and VS Code mapping.

  Scenario: Dark mode default
    Given the page reports prefers-color-scheme dark and no host variables
    And the board fixture "full"
    When the board renders
    Then the dark palette is applied

  Scenario: VS Code theme mapping
    Given the document defines --vscode-editor-background as "#123456"
    And the board fixture "full"
    When the board renders
    Then the board background is "#123456"

  Scenario: Host token overrides default
    Given the host sets --boardy-accent to "#ff8800" on the document root
    And the board fixture "full"
    When the board renders
    Then accent-colored elements use "#ff8800"

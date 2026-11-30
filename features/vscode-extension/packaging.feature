@vscode-extension
Feature: Packaged extension
  The extension ships as a single .vsix with the bundled extension and renderer, and nothing else.

  Scenario: VSIX contents
    When the package build runs
    Then a ".vsix" is produced that is no larger than 1 MB
    And it contains "dist/extension.js" and "media/boardy-renderer.iife.js"
    And it contains no "node_modules" entries
    And it contains no "test", "src" or "test-fixtures" entries

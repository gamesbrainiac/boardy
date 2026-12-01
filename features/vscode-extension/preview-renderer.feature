@vscode-extension
Feature: Renderer host integration
  The preview renders with the real Boardy renderer and follows the editor theme.

  Scenario: Theme switch restyles preview
    Given a preview is opened
    When the color theme changes to "light"
    Then the webview receives a "theme" message with kind "light"
    And the same preview panel stays open with its HTML unchanged

  Scenario: Board content is sent only as data
    Given a task title containing "<script>alert(1)</script>"
    When the preview is opened and updated
    Then the webview HTML contains no board text
    And the board text arrives only in the "update" message log

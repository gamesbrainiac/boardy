@vscode-extension
Feature: Board preview
  A read-only webview preview of a board file opens beside its source.

  Scenario: Open preview to the side
    Given "plan.board.md" is the active editor
    When the user runs "Boardy: Open Preview to the Side"
    Then a webview titled "Board: plan" opens in the editor group beside the source
    And it renders the board parsed from the current document text

  Scenario: Command without an active board
    Given the active editor is "notes.md"
    When the user runs "Boardy: Open Board Preview"
    Then an information message says a ".board.md" file must be active and no preview opens

  Scenario: CSP applied
    When a preview is opened
    Then its HTML contains a CSP meta tag with "default-src 'none'", a script nonce, and no "connect-src" directive
    And the webview options disable command URIs and restrict local resource roots to the media directory

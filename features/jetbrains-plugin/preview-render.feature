@jetbrains-plugin
Feature: Preview renders the shared renderer bundle
  The preview loads the bundled renderer and passes it the current document text.

  Scenario: Initial render
    Given `plan.board.md` contains three tasks
    When the preview finishes loading
    Then the renderer receives the full document text exactly once for the initial render

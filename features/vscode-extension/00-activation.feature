@vscode-extension
Feature: Activation
  The extension activates from the workspace alone. This file sorts first so the check runs
  before any other scenario opens a document or calls activate() on the extension.

  Scenario: Activates for a board workspace
    Given a workspace containing "plan.board.md"
    When the workspace is opened
    Then the Boardy extension is active

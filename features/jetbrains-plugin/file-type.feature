@jetbrains-plugin
Feature: Boardy file type
  The plugin registers a file type for `*.board.md` files so the IDE recognises boards.

  Scenario: Board file recognised
    Given a project containing `plan.board.md` and `README.md`
    When the IDE resolves their file types
    Then `plan.board.md` has the Boardy file type and `README.md` does not

  Scenario: Markdown highlighting retained
    Given the Markdown plugin is installed and a project contains `plan.board.md`
    When `plan.board.md` is opened in the text editor
    Then its PSI language is Markdown

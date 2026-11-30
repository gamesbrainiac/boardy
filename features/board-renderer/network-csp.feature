@board-renderer
Feature: Zero network and strict CSP
  The renderer must never touch the network and must run under a strict Content Security Policy.

  Scenario: Zero network requests
    Given the board fixture "full"
    And a task body with image and link markdown is appended
    When network requests are recorded while the board renders and every drawer is opened
    Then only the harness page, bundle and stylesheet were requested

  Scenario: Renders under strict CSP
    Given the board fixture "full"
    When the board renders under the strict CSP with console capture
    Then the board is rendered
    And no securitypolicyviolation event fired
    And the console has no CSP errors

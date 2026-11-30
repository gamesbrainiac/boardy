@board-renderer
Feature: Task detail drawer and content sanitization
  Activating a card opens a read-only detail drawer. Task bodies are untrusted: they render
  through a safe markdown subset, never as raw HTML.

  Scenario: Log shown newest first
    Given a task with log entries at "21:04" and "21:30"
    When its detail drawer is opened
    Then the "21:30" entry is listed before the "21:04" entry

  Scenario: Script in task body is inert
    Given a task body containing "<img src=x onerror=alert(1)>" and "<script>alert(1)</script>"
    When its detail drawer is opened
    Then the markup is shown as literal text and no script executes

  Scenario: javascript link not rendered
    Given a task body containing "[click](javascript:alert(1))"
    When its detail drawer is opened
    Then no link with a "javascript:" URL exists in the DOM

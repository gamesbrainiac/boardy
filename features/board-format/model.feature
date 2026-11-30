@board-format
Feature: Canonical JSON model
  A parsed board is exposed as a JSON-serializable model described by a published JSON Schema,
  so the renderer and editor plugins all consume the same contract.

  Scenario: Model validates against schema
    Given every document in the conformance corpus
    When each is parsed to the JSON model with derived states
    Then every model validates against "schema/board.schema.json"

// Capabilities with their own runners (playwright-bdd, VS Code extension host,
// cucumber-jvm) are excluded by Feature tag; cucumber-js `paths` has no negation.
const EXCLUDED = ['@board-renderer', '@live-preview', '@vscode-extension', '@jetbrains-plugin'];

// gherkin.ts sets BOARDY_PARTIAL_REPORT for filtered runs so they cannot replace the full report.
const REPORT = process.env.BOARDY_PARTIAL_REPORT
  ? 'reports/bdd-partial/cucumber-js.json'
  : 'reports/bdd/cucumber-js.json';

export default {
  import: ['features/support/**/*.ts', 'features/step_definitions/**/*.ts'],
  paths: ['features/**/*.feature'],
  tags: EXCLUDED.map((t) => `not ${t}`).join(' and '),
  format: ['progress', `json:${REPORT}`],
  strict: true,
};

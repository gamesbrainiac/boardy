// Capabilities with their own runners (playwright-bdd, VS Code extension host,
// cucumber-jvm) are excluded by Feature tag; cucumber-js `paths` has no negation.
const EXCLUDED = ['@board-renderer', '@live-preview', '@vscode-extension', '@jetbrains-plugin'];

export default {
  import: ['features/support/**/*.ts', 'features/step_definitions/**/*.ts'],
  paths: ['features/**/*.feature'],
  tags: EXCLUDED.map((t) => `not ${t}`).join(' and '),
  format: ['progress', 'json:reports/bdd/cucumber-js.json'],
  strict: true,
};

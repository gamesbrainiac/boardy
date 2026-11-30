import { defineConfig, devices } from '@playwright/test';
import { cucumberReporter, defineBddConfig } from 'playwright-bdd';

const testDir = defineBddConfig({
  featuresRoot: '../../features',
  features: ['../../features/board-renderer/*.feature', '../../features/live-preview/*.feature'],
  steps: 'features-steps/*.ts',
  outputDir: '.features-gen',
});

export default defineConfig({
  testDir,
  reporter: [['list'], cucumberReporter('json', { outputFile: 'reports/bdd.json' })],
  use: { baseURL: 'http://localhost:4173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'vite --config harness/vite.config.ts',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
  },
});

import { defineConfig, devices } from '@playwright/test';
import { cucumberReporter, defineBddConfig } from 'playwright-bdd';

/** Playwright options that take a separate value, so that value is not mistaken for a file filter. */
const VALUE_FLAGS = new Set([
  '-c',
  '--config',
  '--project',
  '-j',
  '--workers',
  '--reporter',
  '--retries',
  '--timeout',
  '--shard',
  '--repeat-each',
  '--max-failures',
  '--output',
  '--trace',
  '--browser',
  '--global-timeout',
  '--ui-host',
  '--ui-port',
  '--tsconfig',
  '--update-snapshots',
  '--update-source-method',
  '--fail-on-flaky-tests',
  '--test-list',
  '--test-list-invert',
]); // prettier-ignore

/** True when the command line restricts the run (grep, file args, --last-failed, --only-changed). */
function isFilteredRun(args: readonly string[]): boolean {
  const rest = args.slice(args.indexOf('test') + 1);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] ?? '';
    const flag = a.split('=')[0] ?? a;
    if (['-g', '--grep', '--grep-invert', '--last-failed', '--only-changed'].includes(flag))
      return true;
    if (VALUE_FLAGS.has(a)) i++;
    else if (!a.startsWith('-')) return true;
  }
  return false;
}

// A filtered run writes reports/partial-bdd.json, which the traceability checker never reads.
const reportFile = isFilteredRun(process.argv) ? 'reports/partial-bdd.json' : 'reports/bdd.json';

const testDir = defineBddConfig({
  featuresRoot: '../../features',
  features: ['../../features/board-renderer/*.feature', '../../features/live-preview/*.feature'],
  steps: 'features-steps/*.ts',
  outputDir: '.features-gen',
});

export default defineConfig({
  testDir,
  reporter: [['list'], cucumberReporter('json', { outputFile: reportFile })],
  use: { baseURL: 'http://localhost:4173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'vite --config harness/vite.config.ts',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
  },
});

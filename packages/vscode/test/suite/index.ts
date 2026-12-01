import { dirname, join, resolve } from 'node:path';
import { loadConfiguration, runCucumber } from '@cucumber/cucumber/api';

/** Entry point loaded by the extension host (see test/run.mjs). Exits via thrown error on failure. */
export async function run(): Promise<void> {
  const cwd = process.env.BOARDY_TEST_ROOT ?? resolve(__dirname, '..', '..');
  const featuresDir =
    process.env.BOARDY_FEATURES_DIR ?? join(cwd, '..', '..', 'features', 'vscode-extension');
  const stepsDir = process.env.BOARDY_STEPS_DIR ?? join(__dirname, 'steps');
  // Restricting the run (features directory override) must not replace the full report.
  const filtered = Boolean(process.env.BOARDY_FEATURES_DIR);
  const report = join(cwd, 'reports', filtered ? 'partial-bdd.json' : 'bdd.json');
  const { runConfiguration } = await loadConfiguration({
    file: false,
    provided: {
      paths: [join(featuresDir, '**', '*.feature')],
      require: [join(stepsDir, '**', '*.cjs')],
      format: [`json:${report}`],
      strict: true,
    },
  });
  const { success } = await runCucumber(runConfiguration, {
    cwd: dirname(featuresDir),
  });
  if (!success) throw new Error('Cucumber scenarios failed');
}

// Builds the test bundles, downloads a pinned VS Code into .vscode-test/ (gitignored), and
// launches the extension host, which runs Cucumber via test/suite/index.ts.

import { globSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-electron';
import { build } from 'esbuild';
import { copyRendererAssets } from '../copy-renderer.mjs';

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(pkgRoot, '.test-out');
const VSCODE_VERSION = '1.101.2';

const common = {
  absWorkingDir: pkgRoot,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode', '@cucumber/cucumber', '@cucumber/cucumber/*'],
  sourcemap: true,
  logLevel: 'warning',
};
await build({
  ...common,
  entryPoints: ['test/suite/index.ts'],
  outfile: '.test-out/suite/index.js',
});
const steps = globSync('test/steps/**/*.ts', { cwd: pkgRoot });
if (steps.length > 0) {
  await build({
    ...common,
    entryPoints: steps,
    outdir: '.test-out/steps',
    outExtension: { '.js': '.cjs' },
    outbase: 'test/steps',
  });
}
await build({
  ...common,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  external: ['vscode'],
});

copyRendererAssets();

const passthrough = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => k.startsWith('BOARDY_')),
);
try {
  await runTests({
    version: VSCODE_VERSION,
    cachePath: join(pkgRoot, '.vscode-test'),
    extensionDevelopmentPath: pkgRoot,
    extensionTestsPath: join(outDir, 'suite', 'index.js'),
    launchArgs: [
      process.env.BOARDY_FIXTURE ?? join(pkgRoot, 'test-fixtures'),
      '--disable-extensions',
      '--disable-workspace-trust',
    ],
    extensionTestsEnv: { ...passthrough, BOARDY_STEPS_DIR: join(outDir, 'steps') },
  });
} catch (error) {
  console.error(
    'Extension-host Gherkin run failed:',
    error instanceof Error ? error.message : error,
  );
  process.exit(1);
}

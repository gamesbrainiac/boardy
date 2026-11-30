import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { copyRendererAssets } from './copy-renderer.mjs';

const root = dirname(fileURLToPath(import.meta.url));

// The extension host runs CommonJS on Node 20 (VS Code 1.90). `vscode` is provided by the host.
await build({
  absWorkingDir: root,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode'],
  sourcemap: true,
  logLevel: 'info',
});

copyRendererAssets();

import { cpSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsup';

// `boardy view` serves the renderer bundle. Rather than resolving @boardy/renderer at runtime,
// the build copies its dist (IIFE + CSS) to dist/assets, so the CLI is self-contained.
// turbo orders this after the renderer build via the workspace devDependency.
const rendererDist = dirname(fileURLToPath(import.meta.resolve('@boardy/renderer')));

export default defineConfig({
  entry: { boardy: 'src/boardy.ts' },
  format: ['esm'],
  platform: 'node',
  target: 'node22',
  bundle: true,
  // Bundle the workspace core into the single CLI file; commander stays a runtime dependency.
  noExternal: ['@boardy/core'],
  splitting: false,
  sourcemap: false,
  dts: false,
  clean: true,
  outDir: 'dist',
  onSuccess: async () => {
    for (const f of ['boardy-renderer.iife.js', 'boardy-renderer.css']) {
      cpSync(resolve(rendererDist, f), resolve('dist/assets', f));
    }
    // `boardy skill install` writes this file; the repository root holds the only copy.
    cpSync(resolve('../../skills'), resolve('dist/skills'), { recursive: true });
  },
  banner: {
    // The bundled core pulls in CommonJS `yaml`, whose `require('process')` needs a real require.
    js: "#!/usr/bin/env node\nimport { createRequire as __boardyCreateRequire } from 'node:module';\nconst require = __boardyCreateRequire(import.meta.url);",
  },
});

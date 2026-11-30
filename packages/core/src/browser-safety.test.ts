import { builtinModules } from 'node:module';
import { resolve } from 'node:path';
import * as esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';

const entry = resolve(import.meta.dirname, 'index.ts');
const nodeBuiltins = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));

describe('browser safety', () => {
  it('bundles for the browser platform with no Node built-ins', async () => {
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      platform: 'browser',
      format: 'esm',
      write: false,
      metafile: true,
      logLevel: 'silent',
    });

    expect(result.errors).toEqual([]);
    expect(result.outputFiles).toHaveLength(1);

    const imports = Object.values(result.metafile.inputs).flatMap((input) =>
      input.imports.map((imp) => imp.path),
    );
    const externals = Object.values(result.metafile.inputs).flatMap((input) =>
      input.imports.filter((imp) => imp.external).map((imp) => imp.path),
    );

    expect(Object.keys(result.metafile.inputs).length).toBeGreaterThan(0);
    expect(imports.filter((p) => p.startsWith('node:'))).toEqual([]);
    expect(imports.filter((p) => nodeBuiltins.has(p))).toEqual([]);
    expect(externals).toEqual([]);
  });
});

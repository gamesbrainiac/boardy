import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSION } from './program.js';

// `npm install --global` of a packed @agentboardy/cli fetches its runtime dependencies from the
// registry. Workspace packages are not published, so they must be bundled into dist
// (see tsup.config.ts) and listed only as devDependencies.
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  version: string;
  bin?: Record<string, string>;
  dependencies?: Record<string, string>;
};

describe('@agentboardy/cli package', () => {
  it('reports the manifest version', () => {
    expect(VERSION).toBe(pkg.version);
  });

  it('exposes the boardy bin', () => {
    expect(pkg.bin).toEqual({ boardy: './dist/boardy.js' });
  });

  it('has no workspace packages among its runtime dependencies', () => {
    const workspaceDeps = Object.entries(pkg.dependencies ?? {})
      .filter(([, spec]) => spec.startsWith('workspace:'))
      .map(([name]) => name);
    expect(workspaceDeps).toEqual([]);
  });
});

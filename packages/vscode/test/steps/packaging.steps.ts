import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Then, When } from '@cucumber/cucumber';
import pkg from '../../package.json';

// Bundled to CJS (.test-out/steps), so __dirname is .test-out/steps and two levels up is the package root.
const pkgRoot = resolve(__dirname, '..', '..');
const vsixPath = join(pkgRoot, `${pkg.name}-${pkg.version}.vsix`);

let entries: string[] = [];

/** VSIX entries live under the `extension/` prefix; strip it so paths read as package-relative. */
function packagedPaths(): string[] {
  return entries.map((e) => e.replace(/^extension\//, ''));
}

When('the package build runs', () => {
  execFileSync('pnpm', ['run', 'package'], { cwd: pkgRoot, stdio: 'pipe' });
  entries = execFileSync('unzip', ['-Z1', vsixPath], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
});

Then('a ".vsix" is produced that is no larger than 1 MB', () => {
  const size = statSync(vsixPath).size;
  assert.ok(size <= 1024 * 1024, `vsix is ${size} bytes`);
});

Then('it contains {string} and {string}', (a: string, b: string) => {
  const paths = packagedPaths();
  for (const p of [a, b]) assert.ok(paths.includes(p), `missing ${p}`);
});

Then('it contains no {string} entries', (dir: string) => {
  const offenders = packagedPaths().filter((p) => p === dir || p.startsWith(`${dir}/`));
  assert.deepEqual(offenders, []);
});

Then('it contains no {string}, {string} or {string} entries', (a: string, b: string, c: string) => {
  const offenders = packagedPaths().filter((p) =>
    [a, b, c].some((d) => p === d || p.startsWith(`${d}/`)),
  );
  assert.deepEqual(offenders, []);
});

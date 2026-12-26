import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { loadDocs } from './docs.ts';

function load(markdown: string) {
  const dir = mkdtempSync(join(tmpdir(), 'boardy-site-'));
  writeFileSync(join(dir, 'guide.md'), markdown);
  return loadDocs(dir)[0];
}

it('escapes a title that contains angle brackets', () => {
  expect(load('# Use `<id>` & *more*\n')?.label).toBe('Use &lt;id&gt; &amp; more');
});

it('builds heading ids from the text, without markup or entities', () => {
  const doc = load('# Guide\n\n## The `--force` & **`<id>`** flags\n');
  expect(doc?.sections[0]?.id).toBe('the---force--id-flags');
});

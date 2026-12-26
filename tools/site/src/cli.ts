#!/usr/bin/env node
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { docPage } from './doc-page.ts';
import { type Doc, loadDocs } from './docs.ts';
import { landingPage } from './landing.ts';

const siteRoot = resolve(import.meta.dirname, '..');
const { values } = parseArgs({
  options: {
    docs: { type: 'string', default: resolve(siteRoot, '../../docs') },
    out: { type: 'string', default: join(siteRoot, 'dist') },
  },
});

let docs: Doc[];
try {
  docs = loadDocs(resolve(values.docs));
} catch (error) {
  console.error(`site build failed: ${(error as Error).message}`);
  process.exit(1);
}

const out = resolve(values.out);
const fonts = join(out, 'assets/fonts');
// Only the generated folders are cleared, so a mistyped --out cannot wipe other files.
for (const dir of ['docs', 'assets']) rmSync(join(out, dir), { recursive: true, force: true });
mkdirSync(join(out, 'docs'), { recursive: true });
cpSync(join(siteRoot, 'assets'), join(out, 'assets'), { recursive: true });
mkdirSync(fonts, { recursive: true });
for (const font of ['red-hat-display', 'jetbrains-mono']) {
  const pkg = dirname(fileURLToPath(import.meta.resolve(`@fontsource-variable/${font}/index.css`)));
  copyFileSync(join(pkg, `files/${font}-latin-wght-normal.woff2`), join(fonts, `${font}.woff2`));
  copyFileSync(join(pkg, 'LICENSE'), join(fonts, `${font}-LICENSE.txt`));
}

writeFileSync(join(out, 'index.html'), landingPage(docs));
for (const doc of docs) writeFileSync(join(out, 'docs', doc.page), docPage(doc, docs));
console.log(`site built: ${docs.length + 1} pages in ${out}`);

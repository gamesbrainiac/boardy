#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DIAGNOSTICS } from '../../../packages/core/src/diagnostics.ts';
import { missingCodes } from './check.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const args = process.argv.slice(2);
const docIdx = args.indexOf('--doc');
const docPath =
  docIdx >= 0 ? resolve(args[docIdx + 1] ?? '') : resolve(repoRoot, 'docs/diagnostics.md');

let markdown: string;
try {
  markdown = readFileSync(docPath, 'utf8');
} catch {
  console.error(`doc-check failed: cannot read ${docPath}`);
  process.exit(1);
}

const missing = missingCodes(markdown);
if (missing.length > 0) {
  console.error(
    `doc-check failed: ${missing.length} diagnostic code(s) have no section in ${docPath}:`,
  );
  for (const entry of missing) console.error(`  - ${entry}`);
  process.exit(1);
}
console.log(`doc-check passed: ${Object.keys(DIAGNOSTICS).length} codes documented`);

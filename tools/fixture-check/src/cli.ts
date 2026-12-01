#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parse, validate } from '../../../packages/core/src/index.ts';

const args = process.argv.slice(2);
const rootIdx = args.indexOf('--root');
const root =
  rootIdx >= 0 ? resolve(args[rootIdx + 1] ?? '') : resolve(import.meta.dirname, '../../..');

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', 'coverage']);

function walk(dir: string, out: string[]): void {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names.sort()) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name.endsWith('.board.md') && !name.endsWith('.invalid.board.md')) out.push(full);
  }
}

function packageDirs(sub: string): string[] {
  const pkgs = join(root, 'packages');
  try {
    return readdirSync(pkgs).map((p) => join(pkgs, p, sub));
  } catch {
    return [];
  }
}

const roots = [
  join(root, 'features'),
  join(root, 'examples'),
  ...packageDirs('test-fixtures'),
  ...packageDirs('corpus'),
  ...packageDirs('bench'),
];
const files: string[] = [];
for (const r of roots) walk(r, files);

let failed = 0;
for (const file of files) {
  const errors = validate(parse(readFileSync(file, 'utf8'))).filter((d) => d.severity === 'error');
  if (errors.length === 0) continue;
  failed++;
  console.error(`${relative(root, file)}:`);
  for (const d of errors) console.error(`  ${d.code} ${d.line}:${d.column} ${d.message}`);
}
if (failed > 0) {
  console.error(`fixture-check failed: ${failed} of ${files.length} fixture(s) have errors`);
  process.exit(1);
}
console.log(`fixture-check passed: ${files.length} fixtures valid`);

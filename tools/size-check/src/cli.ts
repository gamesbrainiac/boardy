#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const KB = 1024;
const DEFAULT_BUDGET_KB = 90;
const repoRoot = resolve(import.meta.dirname, '../../..');
const rendererDist = resolve(repoRoot, 'packages/renderer/dist');
const defaultFiles = [
  resolve(rendererDist, 'boardy-renderer.iife.js'),
  resolve(rendererDist, 'boardy-renderer.css'),
];

const args = process.argv.slice(2);

function fail(message: string, code = 2): never {
  console.error(`size-check: ${message}`);
  process.exit(code);
}

/** Every value that follows `name`, e.g. `--file a --file b`. */
function flagValues(name: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== name) continue;
    const value = args[i + 1];
    if (value === undefined) fail(`${name} needs a value`);
    out.push(value);
    i++;
  }
  return out;
}

if (args.includes('--build')) {
  const res = spawnSync('pnpm', ['--filter', '@boardy/renderer', 'build'], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

const fileFlags = flagValues('--file');
const budgetFlag = flagValues('--budget')[0];
const budgetKb = budgetFlag === undefined ? DEFAULT_BUDGET_KB : Number(budgetFlag);
if (!Number.isFinite(budgetKb) || budgetKb <= 0) fail(`invalid --budget ${budgetFlag}`);

const files = fileFlags.length > 0 ? fileFlags.map((f) => resolve(f)) : defaultFiles;

const sizes = files.map((file) => {
  let raw: Buffer;
  try {
    raw = readFileSync(file);
  } catch (err) {
    fail(`cannot read ${file}: ${(err as Error).message}`);
  }
  return { file, gzipped: gzipSync(raw, { level: 9 }).length };
});

const totalBytes = sizes.reduce((sum, s) => sum + s.gzipped, 0);
const totalKb = (totalBytes / KB).toFixed(1);
const breakdown = sizes.map((s) => `  ${(s.gzipped / KB).toFixed(1)} KB  ${s.file}`);

if (totalBytes > budgetKb * KB) {
  console.error(`size-check failed: ${totalKb} KB gzipped exceeds the ${budgetKb} KB budget`);
  for (const line of breakdown) console.error(line);
  process.exit(1);
}

console.log(`size-check passed: ${totalKb} KB gzipped (budget ${budgetKb} KB)`);
for (const line of breakdown) console.log(line);

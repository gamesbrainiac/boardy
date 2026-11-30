#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type AllowlistEntry, evaluateAudit } from './audit.ts';
import { checkPackageVersions, checkWorkflows } from './check.ts';

function runAudit(root: string): string[] {
  const allowPath = resolve(root, 'audit-allowlist.json');
  const allowlist: AllowlistEntry[] = existsSync(allowPath)
    ? (JSON.parse(readFileSync(allowPath, 'utf8')) as AllowlistEntry[])
    : [];
  const res = spawnSync('pnpm', ['audit', '--audit-level', 'high', '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  let json: unknown;
  try {
    json = JSON.parse(res.stdout);
  } catch {
    return [`pnpm audit produced no parseable JSON (exit ${res.status}): ${res.stderr.trim()}`];
  }
  const { failures, expired } = evaluateAudit(json, allowlist);
  return failures.map(
    (f) => `audit: ${f}${expired.includes(f) ? ' (allowlist entry expired)' : ''}`,
  );
}

const args = process.argv.slice(2);
const skipAudit = args.includes('--skip-audit');
const rootIdx = args.indexOf('--root');
const root = resolve(rootIdx >= 0 ? (args[rootIdx + 1] ?? '.') : process.cwd());

const offenders = [...checkPackageVersions(root), ...checkWorkflows(root)];
if (!skipAudit) offenders.push(...runAudit(root));

if (offenders.length > 0) {
  console.error(`pin-check failed (${offenders.length}):`);
  for (const o of offenders) console.error(`  - ${o}`);
  process.exit(1);
}
console.log('pin-check passed');

import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

/** Cucumber options that take a separate value, so that value is not mistaken for a feature path. */
const VALUE_FLAGS = new Set([
  '-c',
  '--config',
  '-f',
  '--format',
  '--format-options',
  '-i',
  '--import',
  '-r',
  '--require',
  '-p',
  '--profile',
  '--parallel',
  '--retry',
  '--retry-tag-filter',
  '--world-parameters',
  '--order',
  '--language',
  '--require-module',
  '-n',
  '--name',
  '-t',
  '--tags',
  '--shard',
]); // prettier-ignore

/** True when the arguments restrict the run: tags, names, feature paths or a dry run. */
export function isFilteredRun(args: readonly string[]): boolean {
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? '';
    const flag = a.split('=')[0] ?? a;
    if (['-t', '--tags', '-n', '--name', '--dry-run'].includes(flag)) return true;
    if (VALUE_FLAGS.has(a)) i++;
    else if (!a.startsWith('-')) return true;
  }
  return false;
}

/** Runs Cucumber with raw V8 coverage collected into .coverage/v8 (merged by coverage.ts via c8). */
const args = process.argv.slice(2);
const raw = resolve('.coverage', 'v8');
rmSync(raw, { recursive: true, force: true });
mkdirSync(raw, { recursive: true });
const res = spawnSync(
  process.execPath,
  ['--import', 'tsx', 'node_modules/@cucumber/cucumber/bin/cucumber.js', ...args],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_V8_COVERAGE: raw,
      // A filtered run writes reports/bdd-partial/, which the traceability checker never reads.
      ...(isFilteredRun(args) ? { BOARDY_PARTIAL_REPORT: '1' } : {}),
    },
  },
);
process.exit(res.status ?? 1);

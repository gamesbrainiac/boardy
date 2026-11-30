import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

/** Runs Cucumber with raw V8 coverage collected into .coverage/v8 (merged by coverage.ts via c8). */
const raw = resolve('.coverage', 'v8');
rmSync(raw, { recursive: true, force: true });
mkdirSync(raw, { recursive: true });
const res = spawnSync(
  process.execPath,
  ['--import', 'tsx', 'node_modules/@cucumber/cucumber/bin/cucumber.js', ...process.argv.slice(2)],
  { stdio: 'inherit', env: { ...process.env, NODE_V8_COVERAGE: raw } },
);
process.exit(res.status ?? 1);

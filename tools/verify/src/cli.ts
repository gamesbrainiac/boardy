#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { resolveSteps } from './steps.ts';

interface Outcome {
  name: string;
  ok: boolean;
  ms: number;
}

const keepGoing = process.argv.includes('--continue');
const steps = resolveSteps();
const outcomes: Outcome[] = [];

for (const step of steps) {
  console.log(`\n==> ${step.name}: ${step.command} ${step.args.join(' ')}`);
  const start = Date.now();
  const res = spawnSync(step.command, step.args, { stdio: 'inherit' });
  const ok = res.status === 0;
  outcomes.push({ name: step.name, ok, ms: Date.now() - start });
  if (!ok && !keepGoing) break;
}

console.log('\nverify summary');
const width = Math.max(4, ...steps.map((s) => s.name.length));
for (const s of steps) {
  const o = outcomes.find((x) => x.name === s.name);
  const status = o ? (o.ok ? 'PASS' : 'FAIL') : 'SKIP';
  const dur = o ? `${(o.ms / 1000).toFixed(1)}s` : '-';
  console.log(`  ${s.name.padEnd(width)}  ${status}  ${dur}`);
}

const failed = outcomes.filter((o) => !o.ok);
if (failed.length > 0) {
  console.error(`\nverify failed at step: ${failed.map((f) => f.name).join(', ')}`);
  process.exit(1);
}
console.log('\nverify passed');

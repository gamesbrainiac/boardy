#!/usr/bin/env node
/**
 * `pnpm backfill:history [--dry-run] [--file <board>] [--root <dir>]`
 *
 * Appends `done` Log entries (timestamped from the first git revision that ticked the task in
 * tasks.md) to done tasks that have no `done` event. Idempotent; unresolved tasks are reported.
 */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { runBackfill } from './backfill.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: process.cwd() },
    file: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
});
const root = resolve(values.root as string);
const boardPath = resolve(root, values.file ?? 'boardy.board.md');
const dryRun = values['dry-run'] === true;
const now = process.env.BOARDY_NOW ? new Date(process.env.BOARDY_NOW) : new Date();

try {
  const plan = await runBackfill({ root, boardPath, now, dryRun });
  for (const e of plan.entries) console.log(`${e.timestamp} ${e.agent} ${e.taskId}: done`);
  for (const u of plan.unresolved) console.error(`unresolved ${u.taskId}: ${u.reason}`);
  const distinct = new Set(plan.entries.map((e) => e.timestamp)).size;
  console.error(
    `${dryRun ? 'dry-run: ' : ''}${plan.entries.length} entries, ${distinct} distinct timestamps, ${plan.unresolved.length} unresolved`,
  );
} catch (error) {
  console.error(`backfill:history failed: ${(error as Error).message}`);
  process.exitCode = 1;
}

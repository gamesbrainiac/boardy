#!/usr/bin/env node
/**
 * `pnpm board:sync [--root <dir>] [--board <file>] [--dry-run]`
 *
 * Converts the active OpenSpec changes' tasks.md into `boardy.board.md` (see sync.ts for the
 * board shape and convergence rules). `--dry-run` prints the board to stdout and writes nothing
 * (neither the board nor any tasks.md); a summary goes to stderr.
 */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { syncBoard } from './sync.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: process.cwd() },
    board: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
  },
});
const root = resolve(values.root as string);
const boardPath = resolve(root, values.board ?? 'boardy.board.md');
const dryRun = values['dry-run'] === true;
const now = process.env.BOARDY_NOW ? new Date(process.env.BOARDY_NOW) : new Date();

try {
  const r = await syncBoard({ root, boardPath, now, dryRun });
  for (const w of r.warnings) console.error(`warning: ${w}`);
  const errors = r.diagnostics.filter((d) => d.severity === 'error').length;
  if (dryRun) process.stdout.write(r.text);
  console.error(
    `${dryRun ? 'dry-run: ' : ''}${r.taskCount} tasks (${r.added} added, ${r.doneFromTicks} moved to done, ${r.ticked.length} ticked in tasks.md), ${errors} validation errors`,
  );
} catch (error) {
  console.error(`board:sync failed: ${(error as Error).message}`);
  process.exitCode = 1;
}

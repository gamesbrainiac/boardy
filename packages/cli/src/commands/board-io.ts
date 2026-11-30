import { readFileSync } from 'node:fs';
import { type Board, parse } from '@boardy/core';
import { resolveBoardPath } from '../discovery.js';
import { CliError, usageError } from '../errors.js';
import type { RunIo } from '../program.js';

export interface LoadedBoard {
  path: string;
  board: Board;
  now: Date;
}

/** The injected clock: `BOARDY_NOW` (ISO timestamp) when set, otherwise the real time. */
export function resolveNow(env: RunIo['env']): Date {
  const raw = env.BOARDY_NOW;
  if (raw === undefined || raw === '') return new Date();
  const now = new Date(raw);
  if (Number.isNaN(now.getTime())) throw usageError(`invalid BOARDY_NOW "${raw}"`);
  return now;
}

/** Discovers, reads and parses the board for a read-only command. */
export function loadBoard(file: string | undefined, io: RunIo): LoadedBoard {
  const path = resolveBoardPath({ file, env: io.env, cwd: io.cwd });
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw usageError(`cannot read board file ${path}`);
  }
  return { path, board: parse(text), now: resolveNow(io.env) };
}

export const notFound = (what: string): CliError => new CliError('not_found', what);

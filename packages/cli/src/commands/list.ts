import { derive } from '@boardy/core';
import { usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { loadBoard } from './board-io.js';
import { STATES, summarize } from './task-view.js';

export interface ListOptions {
  state?: string | undefined;
  agent?: string | undefined;
  group?: string | undefined;
}

/** `boardy list`: tasks in file order, filters ANDed. */
export function runList(
  file: string | undefined,
  opts: ListOptions,
  io: RunIo,
  reporter: Reporter,
): void {
  if (opts.state !== undefined && !(STATES as readonly string[]).includes(opts.state)) {
    throw usageError(`invalid state "${opts.state}"`, [`valid states: ${STATES.join(', ')}`]);
  }
  const { board, now } = loadBoard(file, io);
  const states = derive(board, now);
  const tasks = board.tasks
    .map((t) => summarize(t, states.get(t.id)))
    .filter(
      (t) =>
        (opts.state === undefined || t.state === opts.state) &&
        (opts.agent === undefined || t.agent === opts.agent) &&
        (opts.group === undefined || t.group === opts.group),
    );
  const text = tasks
    .map((t) => [t.id, t.title, t.status ?? '-', t.agent ?? '-', t.state].join('\t'))
    .join('\n');
  reporter.success('list', { tasks }, text);
}

import { type Board, derive, type Task } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, withBoardTransaction } from '../transaction.js';
import { loadBoard, resolveNow } from './board-io.js';
import { type ClaimData, claimTask } from './claim.js';
import { summarize } from './task-view.js';

export interface NextOptions {
  file?: string | undefined;
  agent?: string | undefined;
  claim?: boolean | undefined;
  reclaim?: boolean | undefined;
  group?: string | undefined;
}

export type NextTask = ReturnType<typeof summarize>;

export interface NextData {
  task: NextTask | null;
  claim?: ClaimData;
}

const RANK: Readonly<Record<string, number>> = { urgent: 0, high: 1, medium: 2, low: 3 };
const rank = (task: Task): number => RANK[task.priority ?? ''] ?? 4;

/**
 * The best candidate: ready (and, with `reclaim`, stale) tasks, highest priority first, ties
 * broken by file order. Unknown or unset priorities rank last.
 */
export function selectNext(
  board: Board,
  now: Date,
  opts: { reclaim?: boolean | undefined; group?: string | undefined } = {},
): Task | undefined {
  const states = derive(board, now);
  let best: Task | undefined;
  for (const task of board.tasks) {
    const state = states.get(task.id);
    if (state !== 'ready' && !(opts.reclaim && state === 'stale')) continue;
    if (opts.group !== undefined && task.group !== opts.group) continue;
    if (best === undefined || rank(task) < rank(best)) best = task;
  }
  return best;
}

const describe = (data: NextData): string =>
  data.task === null ? '' : `${data.task.id}\t${data.task.title}`;

/** The selection and claim as one pure command, so both run on the lock's fresh read. */
const nextClaimCommand =
  (opts: NextOptions): BoardCommand<NextData> =>
  (board, ctx) => {
    const task = selectNext(board, ctx.now, opts);
    if (!task) return { board, result: { task: null }, log: [] };
    const claimed = claimTask(board, task.id, ctx);
    const summary = summarize(task, 'claimed');
    return {
      ...claimed,
      result: {
        task: { ...summary, status: claimed.result.status, agent: ctx.agent },
        claim: claimed.result,
      },
    };
  };

/** `boardy next`: read-only unless `--claim`, which selects and claims in one transaction. */
export async function runNext(opts: NextOptions, io: RunIo, reporter: Reporter): Promise<void> {
  if (opts.claim) {
    const agent = resolveAgent({ agent: opts.agent, env: io.env });
    const path = resolveBoardPath({ file: opts.file, env: io.env, cwd: io.cwd });
    const { result } = await withBoardTransaction(
      {
        path,
        agent,
        now: resolveNow(io.env),
        env: io.env,
        onWarning: (w) => io.stderr.write(`${w}\n`),
      },
      nextClaimCommand(opts),
    );
    reporter.success('next', result, describe(result));
    return;
  }
  const { board, now } = loadBoard(opts.file, io);
  const task = selectNext(board, now, opts);
  const data: NextData = {
    task: task ? summarize(task, derive(board, now).get(task.id)) : null,
  };
  reporter.success('next', data, describe(data));
}

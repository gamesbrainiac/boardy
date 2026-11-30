import { MutationError, toggleAcceptance } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, withBoardTransaction } from '../transaction.js';
import { notFound, resolveNow } from './board-io.js';

export interface CheckResult {
  task: string;
  item: number;
  checked: boolean;
  done: number;
  total: number;
}

/** The pure `check` command; `n` is 1-based, an out-of-range `n` is not_found (exit 5). */
export function checkCommand(id: string, n: number): BoardCommand<CheckResult> {
  return (board) => {
    let next: typeof board;
    try {
      next = toggleAcceptance(board, id, n - 1);
    } catch (error) {
      if (error instanceof MutationError && error.code === 'invalid-index') {
        throw notFound(error.message.replace(/item -?\d+$/, `item ${n}`));
      }
      throw error;
    }
    const task = next.tasks.find((t) => t.id === id);
    const item = task?.acceptance[n - 1];
    if (!task || !item) throw new Error('acceptance item vanished');
    return {
      board: next,
      result: {
        task: id,
        item: n,
        checked: item.checked,
        done: task.acceptanceProgress.done,
        total: task.acceptanceProgress.total,
      },
      log: [
        { taskId: id, message: `${item.checked ? 'checked' : 'unchecked'} acceptance item ${n}` },
      ],
    };
  };
}

export interface CheckOptions {
  file?: string | undefined;
  agent?: string | undefined;
}

/** `boardy check <id> <n>`: toggle the n-th (1-based) acceptance item. */
export async function runCheck(
  id: string,
  rawN: string,
  opts: CheckOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  if (!/^\d+$/.test(rawN))
    throw usageError(`invalid item number "${rawN}": expected a positive integer`);
  const n = Number(rawN);
  const agent = resolveAgent({ agent: opts.agent, env: io.env });
  const path = resolveBoardPath({ file: opts.file, env: io.env, cwd: io.cwd });
  const { result } = await withBoardTransaction(
    {
      path,
      agent,
      now: resolveNow(io.env),
      env: io.env,
      onWarning: (warning) => io.stderr.write(`${warning}\n`),
    },
    checkCommand(id, n),
  );
  reporter.success(
    'check',
    result,
    `${id}: item ${n} ${result.checked ? 'checked' : 'unchecked'} (${result.done}/${result.total})`,
  );
}

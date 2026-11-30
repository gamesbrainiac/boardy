import { type Board, derive, setField } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { CliError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, type MutationContext, withBoardTransaction } from '../transaction.js';
import { notFound, resolveNow } from './board-io.js';
import type { LeaseOptions } from './claim.js';

export interface MoveData {
  task: string;
  status: string;
}

export interface MoveOptions extends LeaseOptions {
  force?: boolean | undefined;
}

/** The task, or not-found (exit 5). */
export function requireTask(board: Board, id: string) {
  const task = board.tasks.find((t) => t.id === id);
  if (!task) throw notFound(`task ${id} not found`);
  return task;
}

/** Only the owner may act on a claimed task; unclaimed and stale-claimed tasks are open. */
export function assertOwnerOrUnclaimed(board: Board, id: string, ctx: MutationContext): void {
  const task = requireTask(board, id);
  if (task.agent === undefined || task.agent === ctx.agent) return;
  if (derive(board, ctx.now).get(id) === 'stale') return;
  throw new CliError('conflict', `task ${id} is claimed by ${task.agent}, not ${ctx.agent}`);
}

export const moveCommand =
  (id: string, column: string, force: boolean): BoardCommand<MoveData> =>
  (board, ctx) => {
    requireTask(board, id);
    const target = board.columns.find((c) => c.id === column);
    if (!target) {
      throw notFound(
        `unknown column ${column} (columns: ${board.columns.map((c) => c.id).join(', ')})`,
      );
    }
    assertOwnerOrUnclaimed(board, id, ctx);
    let message = `moved to ${column}`;
    if (target.wip !== undefined) {
      const held = board.tasks.filter((t) => t.status === column && t.id !== id).length;
      if (held >= target.wip) {
        if (!force) {
          throw new CliError('conflict', `column ${column} is at its WIP limit of ${target.wip}`);
        }
        message += ` (forced past WIP limit ${target.wip})`;
      }
    }
    return {
      board: setField(board, id, 'status', column),
      result: { task: id, status: column },
      log: [{ taskId: id, message }],
    };
  };

/** Runs a pure command as the caller; shared by move, release and done. */
export async function runMutation<R>(
  opts: LeaseOptions,
  io: RunIo,
  command: BoardCommand<R>,
): Promise<{ agent: string; result: R }> {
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
    command,
  );
  return { agent, result };
}

/** `boardy move <id> <column>` */
export async function runMove(
  id: string,
  column: string,
  opts: MoveOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  const { result } = await runMutation(opts, io, moveCommand(id, column, opts.force === true));
  reporter.success('move', result, `${id}: moved to ${result.status}`);
}

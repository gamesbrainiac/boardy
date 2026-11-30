import { removeField, setField } from '@boardy/core';
import { CliError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import type { BoardCommand } from '../transaction.js';
import type { LeaseOptions } from './claim.js';
import { assertOwnerOrUnclaimed, type MoveData, requireTask, runMutation } from './move.js';

export const releaseCommand =
  (id: string): BoardCommand<MoveData> =>
  (board, ctx) => {
    requireTask(board, id);
    assertOwnerOrUnclaimed(board, id, ctx);
    const target =
      board.columns.find((c) => c.kind === 'ready') ??
      board.columns.find((c) => c.kind === 'backlog');
    if (!target) throw new CliError('validation', 'board has no ready or backlog column');
    let next = setField(board, id, 'status', target.id);
    next = removeField(next, id, 'agent');
    next = removeField(next, id, 'lease');
    return {
      board: next,
      result: { task: id, status: target.id },
      log: [{ taskId: id, message: 'released' }],
    };
  };

/** `boardy release <id>` */
export async function runRelease(
  id: string,
  opts: LeaseOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  const { result } = await runMutation(opts, io, releaseCommand(id));
  reporter.success('release', result, `${id}: released to ${result.status}`);
}

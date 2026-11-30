import { removeField, setField } from '@boardy/core';
import { CliError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import type { BoardCommand } from '../transaction.js';
import {
  assertOwnerOrUnclaimed,
  type MoveData,
  type MoveOptions,
  requireTask,
  runMutation,
} from './move.js';

export interface DoneOptions extends MoveOptions {
  review?: boolean | undefined;
}

export const doneCommand =
  (id: string, review: boolean, force: boolean): BoardCommand<MoveData> =>
  (board, ctx) => {
    const task = requireTask(board, id);
    assertOwnerOrUnclaimed(board, id, ctx);
    const kind = review ? 'review' : 'done';
    const target = board.columns.find((c) => c.kind === kind);
    if (!target) throw new CliError('validation', `board has no ${kind}-kind column`);
    let message = review ? 'sent to review' : 'done';
    if (!review) {
      const unticked = task.acceptance.filter((item) => !item.checked).map((item) => item.text);
      if (unticked.length > 0) {
        if (!force) {
          throw new CliError(
            'conflict',
            `task ${id} has ${unticked.length} unticked acceptance item${unticked.length === 1 ? '' : 's'}`,
            unticked.map((text) => `- [ ] ${text}`),
          );
        }
        message += ` (forced past unticked acceptance: ${unticked.join('; ')})`;
      }
    }
    return {
      board: removeField(setField(board, id, 'status', target.id), id, 'lease'),
      result: { task: id, status: target.id },
      log: [{ taskId: id, message }],
    };
  };

/** `boardy done <id> [--review]` */
export async function runDone(
  id: string,
  opts: DoneOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  const { result } = await runMutation(
    opts,
    io,
    doneCommand(id, opts.review === true, opts.force === true),
  );
  reporter.success('done', result, `${id}: moved to ${result.status}`);
}

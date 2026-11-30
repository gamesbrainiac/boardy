import { setField } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { CliError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, withBoardTransaction } from '../transaction.js';
import { notFound, resolveNow } from './board-io.js';
import { type LeaseOptions, leaseExpiry } from './claim.js';

export interface HeartbeatData {
  task: string;
  agent: string;
  lease: string;
}

export const heartbeatCommand =
  (id: string): BoardCommand<HeartbeatData> =>
  (board, ctx) => {
    const task = board.tasks.find((t) => t.id === id);
    if (!task) throw notFound(`task ${id} not found`);
    if (task.agent !== ctx.agent) {
      const owner = task.agent === undefined ? 'no one' : task.agent;
      throw new CliError('conflict', `task ${id} is claimed by ${owner}, not ${ctx.agent}`);
    }
    const lease = leaseExpiry(board, ctx);
    return {
      board: setField(board, id, 'lease', lease),
      result: { task: id, agent: ctx.agent, lease },
      log: [{ taskId: id, message: 'heartbeat' }],
    };
  };

/** `boardy heartbeat <id>` */
export async function runHeartbeat(
  id: string,
  opts: LeaseOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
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
    heartbeatCommand(id),
  );
  reporter.success('heartbeat', result, `${id}: lease extended to ${result.lease}`);
}

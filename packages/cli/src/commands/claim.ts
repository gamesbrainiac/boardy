import { type Board, derive, setField } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { CliError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, type MutationContext, withBoardTransaction } from '../transaction.js';
import { notFound, resolveNow } from './board-io.js';

export interface ClaimData {
  task: string;
  status: string;
  agent: string;
  lease: string;
  reclaimedFrom?: string;
}

export interface LeaseOptions {
  file?: string | undefined;
  agent?: string | undefined;
}

const conflict = (message: string): CliError => new CliError('conflict', message);

/** `now` plus the board lease duration, as the second-precision UTC timestamp written to boards. */
export function leaseExpiry(board: Board, ctx: MutationContext): string {
  const ms = board.frontmatter?.leaseMs ?? 30 * 60_000;
  return `${new Date(ctx.now.getTime() + ms).toISOString().slice(0, 19)}Z`;
}

/** Applies the claim to one task; shared with `next --claim`. */
export function claimTask(board: Board, id: string, ctx: MutationContext) {
  const task = board.tasks.find((t) => t.id === id);
  if (!task) throw notFound(`task ${id} not found`);
  const state = derive(board, ctx.now).get(id);
  if (state === 'done') throw conflict(`task ${id} is already done`);
  if (state === 'claimed' && task.agent !== ctx.agent) {
    throw conflict(`task ${id} is claimed by ${task.agent} until ${task.lease}`);
  }
  if (state === 'blocked') {
    const doneIds = new Set(
      board.tasks
        .filter((t) => board.columns.find((c) => c.id === t.status)?.kind === 'done')
        .map((t) => t.id),
    );
    const blockers = task.depends.filter((d) => !doneIds.has(d));
    throw conflict(`task ${id} is blocked by unfinished ${blockers.join(', ')}`);
  }
  const active = board.columns.find((c) => c.kind === 'active');
  if (!active) throw new CliError('validation', 'board has no active-kind column to claim into');
  if (
    active.wip !== undefined &&
    task.status !== active.id &&
    board.tasks.filter((t) => t.status === active.id).length >= active.wip
  ) {
    throw conflict(`column ${active.id} is at its WIP limit of ${active.wip}`);
  }
  const previous = state === 'stale' && task.agent !== ctx.agent ? task.agent : undefined;
  const lease = leaseExpiry(board, ctx);
  let next = setField(board, id, 'status', active.id);
  next = setField(next, id, 'agent', ctx.agent);
  next = setField(next, id, 'lease', lease);
  const message = previous === undefined ? 'claimed' : `claimed (reclaimed from ${previous})`;
  const data: ClaimData = { task: id, status: active.id, agent: ctx.agent, lease };
  if (previous !== undefined) data.reclaimedFrom = previous;
  return { board: next, result: data, log: [{ taskId: id, message }] };
}

export const claimCommand =
  (id: string): BoardCommand<ClaimData> =>
  (board, ctx) =>
    claimTask(board, id, ctx);

/** `boardy claim <id>` */
export async function runClaim(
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
    claimCommand(id),
  );
  reporter.success('claim', result, `${id}: claimed by ${agent} until ${result.lease}`);
}

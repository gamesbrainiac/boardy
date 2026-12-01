import { addTask, type Board } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, withBoardTransaction } from '../transaction.js';
import { resolveNow } from './board-io.js';

export interface AddOptions {
  file?: string | undefined;
  agent?: string | undefined;
  depends?: string | undefined;
  group?: string | undefined;
  priority?: string | undefined;
  status?: string | undefined;
  id?: string | undefined;
  prefix?: string | undefined;
}

export interface AddedTask {
  id: string;
  title: string;
  status: string;
}

function singleLine(name: string, value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const v = value.trim();
  if (v === '' || /[\r\n]/.test(v)) throw usageError(`--${name} must be a non-empty single line`);
  return v;
}

const PREFIX = /^[A-Za-z][A-Za-z0-9]*$/;

/** The pure `add` command: unknown statuses are rejected here, unknown dependencies by validation. */
export function addCommand(title: string, opts: AddOptions): BoardCommand<AddedTask> {
  return (board: Board, ctx) => {
    const status = singleLine('status', opts.status) ?? defaultStatus(board);
    if (!board.columns.some((c) => c.id === status)) {
      throw usageError(`unknown status "${status}"`, [
        `valid statuses: ${board.columns.map((c) => c.id).join(', ')}`,
      ]);
    }
    const fields: Record<string, string> = { status };
    for (const [key, value] of [
      ['depends', singleLine('depends', opts.depends)],
      ['group', singleLine('group', opts.group)],
      ['priority', singleLine('priority', opts.priority)],
    ] as const) {
      if (value !== undefined) fields[key] = value;
    }
    const id = singleLine('id', opts.id);
    const prefix = opts.prefix;
    if (prefix !== undefined && !PREFIX.test(prefix)) {
      throw usageError(`invalid prefix "${prefix}"`, [
        'expected letters then letters or digits, e.g. OPS',
      ]);
    }
    const next = addTask(board, {
      title,
      ...(id === undefined ? {} : { id }),
      ...(prefix === undefined ? {} : { prefix }),
      fields,
    });
    const added = next.tasks[next.tasks.length - 1];
    if (!added) throw new Error('added task not found');
    return {
      board: next,
      result: { id: added.id, title: added.title, status },
      log: [{ taskId: added.id, message: `added by ${ctx.agent}` }],
    };
  };
}

function defaultStatus(board: Board): string {
  const column = board.columns.find((c) => c.kind === 'backlog');
  if (!column) throw usageError('board has no backlog column: pass --status');
  return column.id;
}

/** `boardy add "<title>"`: append a task and print its id. */
export async function runAdd(
  title: string,
  opts: AddOptions,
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
      onWarning: (warning) => io.stderr.write(`${warning}\n`),
    },
    addCommand(title, opts),
  );
  reporter.success('add', { task: result }, result.id);
}

import { type AgentInfo, type Board, removeAgent, setAgent } from '@boardy/core';
import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { CliError, usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, withBoardTransaction } from '../transaction.js';
import { loadBoard, resolveNow } from './board-io.js';

export interface AgentOptions {
  file?: string | undefined;
  agent?: string | undefined;
  model?: string | undefined;
  role?: string | undefined;
  name?: string | undefined;
  force?: boolean | undefined;
}

export interface AgentEntry extends AgentInfo {
  id: string;
}

/** The pure `agent add` command: registry edits affect no task, so no Log entry is requested. */
export function agentAddCommand(id: string, opts: AgentOptions): BoardCommand<AgentEntry> {
  return (board: Board) => {
    const info: AgentInfo = {
      ...(opts.model === undefined ? {} : { model: opts.model }),
      ...(opts.role === undefined ? {} : { role: opts.role }),
      ...(opts.name === undefined ? {} : { name: opts.name }),
    };
    return { board: setAgent(board, id, info), result: { id, ...info }, log: [] };
  };
}

/** The pure `agent remove` command: refuses (exit 3) while tasks reference the agent. */
export function agentRemoveCommand(id: string, opts: AgentOptions): BoardCommand<{ id: string }> {
  return (board: Board) => {
    const next = removeAgent(board, id);
    const refs = board.tasks.filter((t) => t.agent === id).map((t) => t.id);
    if (refs.length > 0 && opts.force !== true) {
      throw new CliError('conflict', `agent ${id} is still referenced by ${refs.join(', ')}`, [
        'pass --force to remove the registry entry and leave the tasks untouched',
      ]);
    }
    return { board: next, result: { id }, log: [] };
  };
}

async function mutate<R>(opts: AgentOptions, io: RunIo, command: BoardCommand<R>): Promise<R> {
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
    command,
  );
  return result;
}

/** `boardy agent add <id>`. */
export async function runAgentAdd(
  id: string,
  opts: AgentOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  if (id.trim() === '') throw usageError('agent id must not be empty');
  const result = await mutate(opts, io, agentAddCommand(id, opts));
  reporter.success('agent add', { agent: result }, result.id);
}

/** `boardy agent remove <id> [--force]`. */
export async function runAgentRemove(
  id: string,
  opts: AgentOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  const result = await mutate(opts, io, agentRemoveCommand(id, opts));
  reporter.success('agent remove', { id: result.id }, result.id);
}

/** `boardy agent list`: the registry in file order. */
export function runAgentList(file: string | undefined, io: RunIo, reporter: Reporter): void {
  const { board } = loadBoard(file, io);
  const agents: AgentEntry[] = [...board.agents].map(([id, info]) => ({ id, ...info }));
  const text = agents
    .map((a) => [a.id, a.model ?? '-', a.role ?? '-', a.name ?? '-'].join('\t'))
    .join('\n');
  reporter.success('agent list', { agents }, text);
}

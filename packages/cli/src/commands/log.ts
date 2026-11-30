import { resolveAgent, resolveBoardPath } from '../discovery.js';
import { usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { type BoardCommand, withBoardTransaction } from '../transaction.js';
import { notFound, resolveNow } from './board-io.js';

export interface LogEntryData {
  timestamp: string;
  agent: string;
  message: string;
}

/** Messages are single-line: embedded newlines (and surrounding blanks) become one space. */
export function normalizeMessage(message: string): string {
  return message.replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/** The pure `log` command: the entry itself is the transaction's bookkeeping. */
export function logCommand(id: string, message: string): BoardCommand<LogEntryData> {
  return (board, ctx) => {
    if (!board.tasks.some((t) => t.id === id)) throw notFound(`task ${id} not found`);
    return {
      board,
      result: { timestamp: ctx.timestamp, agent: ctx.agent, message },
      log: [{ taskId: id, message }],
    };
  };
}

export interface LogOptions {
  file?: string | undefined;
  agent?: string | undefined;
}

/** `boardy log <id> "<message>"`: append a Log entry by the calling agent. */
export async function runLog(
  id: string,
  rawMessage: string,
  opts: LogOptions,
  io: RunIo,
  reporter: Reporter,
): Promise<void> {
  const agent = resolveAgent({ agent: opts.agent, env: io.env });
  const message = normalizeMessage(rawMessage);
  if (message === '') throw usageError('log message must not be empty');
  const path = resolveBoardPath({ file: opts.file, env: io.env, cwd: io.cwd });
  const { result } = await withBoardTransaction(
    {
      path,
      agent,
      now: resolveNow(io.env),
      env: io.env,
      onWarning: (warning) => io.stderr.write(`${warning}\n`),
    },
    logCommand(id, message),
  );
  reporter.success(
    'log',
    { task: id, entry: result },
    `${id}: ${result.timestamp} ${result.agent}: ${result.message}`,
  );
}

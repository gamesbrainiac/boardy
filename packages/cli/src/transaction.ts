import { readFile } from 'node:fs/promises';
import {
  appendLog,
  type Board,
  type Diagnostic,
  MutationError,
  parse,
  serialize,
  setField,
  validate,
} from '@boardy/core';
import { atomicWriteFile } from './atomic-write.js';
import { CliError, usageError } from './errors.js';
import { InvalidLockTimeoutError, LockTimeoutError, resolveLockTimeout, withLock } from './lock.js';
import type { Diagnostic as ReportedDiagnostic } from './reporter.js';

/** What a command knows about the caller: who is mutating, and when. */
export interface MutationContext {
  readonly agent: string;
  readonly now: Date;
  /** `now` as the ISO-8601 UTC timestamp written to the board (second precision). */
  readonly timestamp: string;
}

/** A Log entry the transaction appends (with `updated`) to an affected task. */
export interface LogRequest {
  readonly taskId: string;
  readonly message: string;
}

export interface CommandOutcome<R> {
  /** The mutated board (bookkeeping not yet applied). */
  readonly board: Board;
  readonly result: R;
  /** One entry per affected task; each also gets `updated: <now>`. */
  readonly log: readonly LogRequest[];
}

/** A pure mutating command. Throw a CliError (or core MutationError) to abort without writing. */
export type BoardCommand<R> = (board: Board, ctx: MutationContext) => CommandOutcome<R>;

export interface TransactionOptions {
  /** Absolute board path. */
  readonly path: string;
  readonly agent: string;
  readonly now: Date;
  /** Consulted for `BOARDY_LOCK_TIMEOUT`. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** Receives warnings such as a broken stale lock (default: process stderr). */
  readonly onWarning?: (message: string) => void;
}

export interface TransactionResult<R> {
  readonly result: R;
  /** The board as written. */
  readonly board: Board;
  /** All diagnostics of the written board (pre-existing errors and warnings included). */
  readonly diagnostics: readonly Diagnostic[];
}

/** The write was refused because the result has errors the board did not have (exit 1). */
export class RefusedWriteError extends CliError {
  constructor(readonly diagnostics: readonly Diagnostic[]) {
    super(
      'validation',
      `refusing to write: the change introduces ${diagnostics.length} new error${diagnostics.length === 1 ? '' : 's'}`,
    );
  }
}

/** Diagnostics to report alongside a failure, if the error carries any. */
export function failureDiagnostics(error: unknown): ReportedDiagnostic[] | undefined {
  if (!(error instanceof RefusedWriteError)) return undefined;
  return error.diagnostics.map(({ code, severity, message, line }) => ({
    code,
    severity,
    message,
    line,
  }));
}

/** ISO-8601 UTC at second precision, e.g. `2026-11-30T21:04:00Z`. */
export function formatTimestamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Run `command` as one transaction on the board at `options.path`: acquire the lock, read and
 * parse the board fresh, take baseline diagnostics, run the command, apply bookkeeping (Log entry
 * and `updated` per affected task), validate, refuse the write if any error is new, write
 * atomically, and release the lock (also on failure).
 *
 * @throws {CliError} `lock_timeout` (exit 4), `validation` ({@link RefusedWriteError}, exit 1),
 * `not_found` for an unknown task (exit 5), `usage` for bad input (exit 2).
 */
export async function withBoardTransaction<R>(
  options: TransactionOptions,
  command: BoardCommand<R>,
): Promise<TransactionResult<R>> {
  const { path, agent, now } = options;
  const ctx: MutationContext = { agent, now, timestamp: formatTimestamp(now) };
  // Advance from the injected `now` with real elapsed time, so lock ages stay meaningful.
  const startedAt = performance.now();
  const clock = () => now.getTime() + (performance.now() - startedAt);
  try {
    return await withLock(
      path,
      {
        agent,
        timeoutMs: resolveLockTimeout(options.env as NodeJS.ProcessEnv | undefined),
        now: clock,
        ...(options.onWarning ? { onWarning: options.onWarning } : {}),
      },
      async () => {
        const before = parse(await readBoard(path));
        const baseline = validate(before, { now });
        const outcome = command(before, ctx);
        const after = applyBookkeeping(outcome.board, outcome.log, ctx);
        const diagnostics = validate(after, { now });
        const introduced = newErrors(before, baseline, after, diagnostics);
        if (introduced.length > 0) throw new RefusedWriteError(introduced);
        await atomicWriteFile(path, serialize(after));
        return { result: outcome.result, board: after, diagnostics };
      },
    );
  } catch (error) {
    throw toTransactionError(error);
  }
}

async function readBoard(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    throw usageError(`cannot read board file ${path}`);
  }
}

function applyBookkeeping(board: Board, log: readonly LogRequest[], ctx: MutationContext): Board {
  let next = board;
  for (const { taskId, message } of log) {
    next = setField(next, taskId, 'updated', ctx.timestamp);
    next = appendLog(next, taskId, { timestamp: ctx.timestamp, agent: ctx.agent, message });
  }
  return next;
}

/**
 * Errors of `after` that `before` did not have. Diagnostics carry no task id, so an error is
 * keyed by code, message and the content of its line; keys are counted, so a second identical
 * error (e.g. another task with the same invalid priority) still counts as new.
 */
export function newErrors(
  before: Board,
  baseline: readonly Diagnostic[],
  after: Board,
  diagnostics: readonly Diagnostic[],
): Diagnostic[] {
  const key = (board: Board, d: Diagnostic) =>
    `${d.code}\u0000${d.message}\u0000${board.cst.lines[d.line - 1]?.text.trim() ?? ''}`;
  const budget = new Map<string, number>();
  for (const d of baseline) {
    if (d.severity !== 'error') continue;
    const k = key(before, d);
    budget.set(k, (budget.get(k) ?? 0) + 1);
  }
  const introduced: Diagnostic[] = [];
  for (const d of diagnostics) {
    if (d.severity !== 'error') continue;
    const k = key(after, d);
    const left = budget.get(k) ?? 0;
    if (left > 0) budget.set(k, left - 1);
    else introduced.push(d);
  }
  return introduced;
}

function toTransactionError(error: unknown): unknown {
  if (error instanceof LockTimeoutError) return new CliError('lock_timeout', error.message);
  if (error instanceof InvalidLockTimeoutError) return usageError(error.message);
  if (error instanceof MutationError) {
    return error.code === 'unknown-task'
      ? new CliError('not_found', error.message)
      : usageError(error.message);
  }
  return error;
}

import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { addTask, type Board, MutationError, setField } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { normalizeMessage } from './commands/log.js';
import { CliError } from './errors.js';
import { runCli } from './program.js';
import {
  failureDiagnostics,
  formatTimestamp,
  RefusedWriteError,
  withBoardTransaction,
} from './transaction.js';

const BOARD = `---
boardy: 1
title: Plan
---

### T-001 First
status: ready

### T-005 Bad
status: backlog
priority: p9
`;

const NOW = new Date('2026-11-30T21:00:00Z');

function boardDir(text = BOARD): { dir: string; path: string } {
  const dir = mkdtempSync(join(tmpdir(), 'boardy-tx-'));
  const path = join(dir, 'plan.board.md');
  writeFileSync(path, text);
  return { dir, path };
}

function lockFile(path: string, ageMs: number, agent = 'other'): void {
  const acquiredAt = new Date(NOW.getTime() - ageMs).toISOString();
  writeFileSync(
    `${path}.lock`,
    JSON.stringify({ pid: process.pid, host: hostname(), agent, acquiredAt }),
  );
}

const addBadTask = (board: Board) => ({
  board: addTask(board, { title: 'X', fields: { status: 'backlog', priority: 'p9' } }),
  result: 'added',
  log: [],
});

async function cli(args: string[], cwd: string, env: Record<string, string> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(['node', 'boardy', ...args], {
    stdout: { write: (s) => out.push(s) },
    stderr: { write: (s) => err.push(s) },
    env: { BOARDY_NOW: '2026-11-30T21:00:00Z', ...env },
    cwd,
  });
  return { code, out: out.join(''), err: err.join('') };
}

describe('withBoardTransaction', () => {
  it('applies bookkeeping, writes atomically and releases the lock', async () => {
    const { dir, path } = boardDir();
    const tx = await withBoardTransaction({ path, agent: 'a', now: NOW }, (board, ctx) => ({
      board: setField(board, 'T-001', 'status', 'doing'),
      result: ctx.timestamp,
      log: [{ taskId: 'T-001', message: 'moved to doing' }],
    }));
    expect(tx.result).toBe('2026-11-30T21:00:00Z');
    const text = readFileSync(path, 'utf8');
    expect(text).toContain('status: doing\nupdated: 2026-11-30T21:00:00Z');
    expect(text).toContain('- 2026-11-30T21:00:00Z a: moved to doing');
    expect(tx.diagnostics.map((d) => d.code)).toContain('BD041');
    expect(readdirSync(dir)).toEqual(['plan.board.md']);
  });

  it('refuses a result with new errors, even a duplicate of a pre-existing one', async () => {
    const { dir, path } = boardDir();
    const error = await withBoardTransaction({ path, agent: 'a', now: NOW }, addBadTask).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(RefusedWriteError);
    const refused = error as RefusedWriteError;
    expect(refused.exitCode).toBe(1);
    expect(refused.diagnostics).toHaveLength(1);
    expect(refused.message).toContain('1 new error');
    expect(failureDiagnostics(refused)).toEqual([
      expect.objectContaining({ code: 'BD041', severity: 'error', line: 15 }),
    ]);
    expect(readFileSync(path, 'utf8')).toBe(BOARD);
    expect(readdirSync(dir)).toEqual(['plan.board.md']);
  });

  it('pluralizes several new errors', () => {
    const d = { code: 'BD041', name: 'x', severity: 'error' as const, message: 'm', line: 1 };
    expect(
      new RefusedWriteError([
        { ...d, column: 1 },
        { ...d, column: 2 },
      ]).message,
    ).toContain('2 new errors');
    expect(failureDiagnostics(new Error('x'))).toBeUndefined();
  });

  it('maps lock timeout to exit 4 and leaves the board alone', async () => {
    const { path } = boardDir();
    lockFile(path, 0);
    const error = await withBoardTransaction(
      { path, agent: 'a', now: NOW, env: { BOARDY_LOCK_TIMEOUT: '50' } },
      addBadTask,
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CliError);
    expect((error as CliError).exitCode).toBe(4);
    expect((error as CliError).message).toContain('"other"');
    expect(readFileSync(path, 'utf8')).toBe(BOARD);
    expect(existsSync(`${path}.lock`)).toBe(true);
  });

  it('rejects an invalid BOARDY_LOCK_TIMEOUT as a usage error', async () => {
    const { path } = boardDir();
    const error = await withBoardTransaction(
      { path, agent: 'a', now: NOW, env: { BOARDY_LOCK_TIMEOUT: 'soon' } },
      addBadTask,
    ).catch((e: unknown) => e);
    expect((error as CliError).exitCode).toBe(2);
  });

  it('breaks a stale lock judged by the injected clock and warns', async () => {
    const { path } = boardDir();
    lockFile(path, 60_000, 'old-agent');
    const warnings: string[] = [];
    await withBoardTransaction(
      { path, agent: 'a', now: NOW, onWarning: (m) => warnings.push(m) },
      (board) => ({ board, result: null, log: [{ taskId: 'T-001', message: 'x' }] }),
    );
    expect(warnings.join('\n')).toMatch(/broke stale lock.*old-agent/);
    expect(existsSync(`${path}.lock`)).toBe(false);
  });

  it('maps core mutation errors: unknown task to exit 5, others to exit 2', async () => {
    const { path } = boardDir();
    const run = (code: 'unknown-task' | 'invalid-value') =>
      withBoardTransaction({ path, agent: 'a', now: NOW }, () => {
        throw new MutationError(code, code);
      }).catch((e: unknown) => (e as CliError).exitCode);
    expect(await run('unknown-task')).toBe(5);
    expect(await run('invalid-value')).toBe(2);
    expect(existsSync(`${path}.lock`)).toBe(false);
  });

  it('rethrows other errors unchanged and reports an unreadable board as usage', async () => {
    const { dir, path } = boardDir();
    const boom = new Error('boom');
    await expect(
      withBoardTransaction({ path, agent: 'a', now: NOW }, () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    const missing = await withBoardTransaction(
      { path: join(dir, 'none.board.md'), agent: 'a', now: NOW },
      addBadTask,
    ).catch((e: unknown) => e as CliError);
    expect((missing as CliError).exitCode).toBe(2);
    expect(readdirSync(dir)).toEqual(['plan.board.md']);
  });

  it('formats timestamps at second precision', () => {
    expect(formatTimestamp(new Date('2026-11-30T21:04:05.678Z'))).toBe('2026-11-30T21:04:05Z');
  });
});

describe('boardy log', () => {
  it('appends a flattened single-line entry and reports it as JSON', async () => {
    const { dir, path } = boardDir();
    const r = await cli(['log', 'T-001', 'one\n  two\r\nthree', '--agent', 'a', '--json'], dir);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual({
      ok: true,
      command: 'log',
      data: {
        task: 'T-001',
        entry: { timestamp: '2026-11-30T21:00:00Z', agent: 'a', message: 'one two three' },
      },
    });
    expect(readFileSync(path, 'utf8')).toContain('- 2026-11-30T21:00:00Z a: one two three');
  });

  it('prints the entry in text mode, with the agent from BOARDY_AGENT or the global option', async () => {
    const { dir } = boardDir();
    const r = await cli(['log', 'T-001', 'hi'], dir, { BOARDY_AGENT: 'env-agent' });
    expect(r.out).toBe('T-001: 2026-11-30T21:00:00Z env-agent: hi\n');
    const g = await cli(['--agent', 'g', 'log', 'T-001', 'hi'], dir);
    expect(g.out).toContain('g: hi');
  });

  it('exits 5 for an unknown task, 2 for an empty message or missing agent', async () => {
    const { dir } = boardDir();
    expect((await cli(['log', 'T-404', 'x', '--agent', 'a'], dir)).code).toBe(5);
    expect((await cli(['log', 'T-001', ' \n ', '--agent', 'a'], dir)).code).toBe(2);
    expect((await cli(['log', 'T-001', 'x'], dir)).code).toBe(2);
    expect(readdirSync(dir)).toEqual(['plan.board.md']);
  });

  it('exits 4 on lock timeout', async () => {
    const { dir, path } = boardDir();
    lockFile(path, 0);
    const r = await cli(['log', 'T-001', 'x', '--agent', 'a'], dir, { BOARDY_LOCK_TIMEOUT: '20' });
    expect(r.code).toBe(4);
    expect(r.err).toContain('could not acquire');
  });

  it('normalizes messages', () => {
    expect(normalizeMessage('  a\n\nb  ')).toBe('a b');
  });
});

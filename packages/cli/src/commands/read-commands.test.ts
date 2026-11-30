import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from '../program.js';
import { resolveNow } from './board-io.js';

const BOARD = `---
boardy: 1
title: Plan
---

### T-001 First
status: ready
group: auth

### T-002 Second
status: ready
depends: T-001
priority: high
`;

async function run(args: string[], env: Record<string, string> = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'boardy-read-'));
  writeFileSync(join(cwd, 'plan.board.md'), BOARD);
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

describe('list', () => {
  it('lists all tasks in file order with derived state', async () => {
    const r = await run(['list']);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/T-001.*ready\nT-002.*blocked/);
  });

  it('ANDs filters, including a global --agent', async () => {
    expect((await run(['list', '--state', 'blocked', '--group', 'auth'])).out).toBe('');
    const r = await run(['--agent', 'x', 'list', '--json']);
    expect(JSON.parse(r.out).data.tasks).toEqual([]);
  });

  it('rejects an invalid state with the valid ones', async () => {
    const r = await run(['list', '--state', 'sleeping']);
    expect(r.code).toBe(2);
    expect(r.err).toContain('valid states: ready, blocked');
  });
});

describe('show', () => {
  it('prints fields, and exits 5 for an unknown id', async () => {
    const r = await run(['show', 'T-002']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('depends: T-001');
    expect((await run(['show', 'T-404'])).code).toBe(5);
  });

  it('prints acceptance and log sections', async () => {
    const cwd = mkdtempSync(join(tmpdir(), 'boardy-read-'));
    writeFileSync(
      join(cwd, 'a.board.md'),
      `${BOARD}\nAcceptance:\n- [x] one\n\nLog:\n- 2026-11-30T20:00:00Z a: hi\n`,
    );
    const out: string[] = [];
    await runCli(['node', 'boardy', 'show', 'T-002'], {
      stdout: { write: (s) => out.push(s) },
      stderr: { write: () => {} },
      env: {},
      cwd,
    });
    expect(out.join('')).toContain('acceptance: 1/1');
    expect(out.join('')).toContain('2026-11-30T20:00:00Z a: hi');
  });

  it('fails with usage when the file is unreadable', async () => {
    expect((await run(['show', 'T-001', '--file', 'nope.board.md'])).code).toBe(2);
  });
});

describe('resolveNow', () => {
  it('uses BOARDY_NOW, falls back to the clock, rejects garbage', () => {
    expect(resolveNow({ BOARDY_NOW: '2026-11-30T21:00:00Z' }).toISOString()).toBe(
      '2026-11-30T21:00:00.000Z',
    );
    expect(Math.abs(resolveNow({}).getTime() - Date.now())).toBeLessThan(1000);
    expect(() => resolveNow({ BOARDY_NOW: 'x' })).toThrow('invalid BOARDY_NOW');
  });
});

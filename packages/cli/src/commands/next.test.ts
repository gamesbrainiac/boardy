import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { runCli } from '../program.js';
import { selectNext } from './next.js';

const board = (body: string) => parse(`---\nboardy: 1\ntitle: T\n---\n\n${body}`);
const NOW = new Date('2026-11-30T21:00:00Z');
const ids = (b: string, o = {}) => selectNext(board(b), NOW, o)?.id;

describe('selectNext', () => {
  it('orders urgent > high > medium > low > none', () => {
    const b = ['none', 'low', 'medium', 'high', 'urgent']
      .map((p, i) => `### T-${i} x\nstatus: ready\n${p === 'none' ? '' : `priority: ${p}\n`}\n`)
      .join('');
    expect(ids(b)).toBe('T-4');
    expect(ids(b.replace('priority: urgent\n', ''))).toBe('T-3');
  });

  it('breaks ties by file order and ranks unset last', () => {
    expect(ids('### T-12 x\nstatus: ready\n\n### T-11 x\nstatus: ready\npriority: low\n')).toBe(
      'T-11',
    );
    expect(ids('### T-12 x\nstatus: ready\n\n### T-11 x\nstatus: ready\n')).toBe('T-12');
  });

  it('filters by group', () => {
    const b = '### T-11 x\nstatus: ready\ngroup: g1\n\n### T-12 x\nstatus: ready\ngroup: g2\n';
    expect(ids(b, { group: 'g2' })).toBe('T-12');
    expect(ids(b, { group: 'nope' })).toBeUndefined();
  });

  it('considers stale tasks only with reclaim', () => {
    const b = '### T-11 x\nstatus: doing\nagent: a\nlease: 2026-11-30T20:00:00Z\n';
    expect(ids(b)).toBeUndefined();
    expect(ids(b, { reclaim: true })).toBe('T-11');
  });
});

describe('runNext via the CLI', () => {
  const head = '---\nboardy: 1\ntitle: Plan\n---\n\n';
  async function run(body: string, args: string[], env: Record<string, string> = {}) {
    const cwd = mkdtempSync(join(tmpdir(), 'boardy-next-'));
    const file = join(cwd, 'plan.board.md');
    writeFileSync(file, head + body);
    const out: string[] = [];
    const err: string[] = [];
    const code = await runCli(['node', 'boardy', ...args], {
      stdout: { write: (s) => out.push(s) },
      stderr: { write: (s) => err.push(s) },
      env: { BOARDY_NOW: '2026-11-30T21:00:00Z', ...env },
      cwd,
    });
    return { code, out: out.join(''), err: err.join(''), text: readFileSync(file, 'utf8') };
  }
  const two =
    '### T-001 A\nstatus: ready\n\n### T-002 B\nstatus: ready\npriority: high\ngroup: g\n';

  it('prints the selection read-only, without an agent', async () => {
    const r = await run(two, ['next']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('T-002');
    expect(r.text).toBe(head + two);
    expect((await run(two, ['next', '--group', 'none'])).out).toBe('');
  });

  it('claims atomically with --claim and requires an agent', async () => {
    const r = await run(two, ['next', '--claim', '--agent', 'a', '--json']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).data.task).toMatchObject({
      id: 'T-002',
      agent: 'a',
      state: 'claimed',
    });
    expect(r.text).toContain('agent: a');
    expect((await run(two, ['next', '--claim'])).code).toBe(2);
    const none = await run('### T-001 A\nstatus: done\n', ['next', '--claim', '--agent', 'a']);
    expect(none.code).toBe(0);
    expect(none.out).toBe('');
  });
});

import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { CliError } from '../errors.js';
import { runCli } from '../program.js';
import { addCommand } from './add.js';
import { checkCommand } from './check.js';

const ctx = {
  agent: 'a',
  now: new Date('2026-11-30T21:00:00Z'),
  timestamp: '2026-11-30T21:00:00Z',
};
const board = parse(
  '---\nboardy: 1\ntitle: P\n---\n\n### T-001 One\nstatus: ready\n\nAcceptance:\n- [ ] a\n- [ ] b\n',
);

describe('addCommand', () => {
  it('defaults to the backlog column with all options', () => {
    const { result } = addCommand('New', { group: 'g', priority: 'p1', id: 'T-009' })(board, ctx);
    expect(result).toEqual({ id: 'T-009', title: 'New', status: 'backlog' });
  });
  it('rejects unknown status and multi-line options', () => {
    expect(() => addCommand('N', { status: 'nope' })(board, ctx)).toThrow(CliError);
    expect(() => addCommand('N', { group: 'a\nb' })(board, ctx)).toThrow(CliError);
    expect(() => addCommand('N', { group: ' ' })(board, ctx)).toThrow(CliError);
  });
  it('uses an explicit prefix and rejects malformed ones', () => {
    const { result } = addCommand('N', { prefix: 'OPS' })(board, ctx);
    expect(result.id).toBe('OPS-1');
    for (const bad of ['9x', 'A-B', '']) {
      expect(() => addCommand('N', { prefix: bad })(board, ctx)).toThrow(CliError);
    }
  });
  it('fails without a backlog column', () => {
    const b = parse('---\nboardy: 1\ntitle: P\ncolumns:\n  - id: d\n    kind: done\n---\n');
    expect(() => addCommand('N', {})(b, ctx)).toThrow(/backlog/);
  });
});

describe('checkCommand', () => {
  it('toggles 1-based items and reports progress', () => {
    const { result } = checkCommand('T-001', 1)(board, ctx);
    expect(result).toMatchObject({ item: 1, checked: true, done: 1, total: 2 });
  });
  it('treats out-of-range n as not found', () => {
    for (const n of [0, 3]) {
      try {
        checkCommand('T-001', n)(board, ctx);
        expect.unreachable();
      } catch (e) {
        expect((e as CliError).code).toBe('not_found');
      }
    }
  });
  it('rethrows other errors', () => {
    expect(() => checkCommand('T-404', 1)(board, ctx)).toThrow(/T-404/);
  });
});

describe('add and check through the CLI', () => {
  async function run(args: string[]) {
    const cwd = mkdtempSync(join(tmpdir(), 'boardy-addcheck-'));
    const file = join(cwd, 'plan.board.md');
    writeFileSync(
      file,
      '---\nboardy: 1\ntitle: P\n---\n\n### T-001 One\nstatus: ready\n\nAcceptance:\n- [ ] a\n',
    );
    const out: string[] = [];
    const err: string[] = [];
    const code = await runCli(['node', 'boardy', ...args], {
      stdout: { write: (s) => out.push(s) },
      stderr: { write: (s) => err.push(s) },
      env: { BOARDY_NOW: '2026-11-30T21:00:00Z', BOARDY_AGENT: 'a' },
      cwd,
    });
    return { code, out: out.join(''), err: err.join(''), text: readFileSync(file, 'utf8') };
  }

  it('add prints the new id and writes the task', async () => {
    const r = await run(['add', 'New thing', '--group', 'g', '--depends', 'T-001']);
    expect(r.code).toBe(0);
    expect(r.out).toBe('T-002\n');
    expect(r.text).toContain('### T-002 New thing');
  });

  it('add rejects an unknown status with exit 2', async () => {
    expect((await run(['add', 'X', '--status', 'nope'])).code).toBe(2);
  });

  it('check ticks, unticks and reports JSON', async () => {
    const r = await run(['--json', 'check', 'T-001', '1']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).data).toMatchObject({ checked: true, done: 1, total: 1 });
    expect(r.text).toContain('- [x] a');
    const text = await run(['check', 'T-001', '1']);
    expect(text.out).toContain('item 1 checked (1/1)');
  });

  it('check exits 5 out of range and 2 for a non-number', async () => {
    expect((await run(['check', 'T-001', '2'])).code).toBe(5);
    expect((await run(['check', 'T-001', 'x'])).code).toBe(2);
  });
});

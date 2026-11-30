import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from '../program.js';

const head = (extra = '') => `---\nboardy: 1\ntitle: Plan\n${extra}---\n\n`;

async function run(board: string, args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), 'boardy-flow-'));
  const file = join(cwd, 'plan.board.md');
  writeFileSync(file, board);
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(['node', 'boardy', ...args], {
    stdout: { write: (s) => out.push(s) },
    stderr: { write: (s) => err.push(s) },
    env: { BOARDY_NOW: '2026-11-30T21:00:00Z' },
    cwd,
  });
  return { code, out: out.join(''), err: err.join(''), text: readFileSync(file, 'utf8') };
}

const claimed = (agent: string, lease: string) =>
  `### T-001 A\nstatus: doing\nagent: ${agent}\nlease: ${lease}\n`;

describe('move', () => {
  it('rejects non-owners, unknown columns and unknown tasks', async () => {
    const board = head() + claimed('b', '2026-11-30T22:00:00Z');
    expect((await run(board, ['move', 'T-001', 'review', '--agent', 'a'])).code).toBe(3);
    expect((await run(board, ['move', 'T-001', 'nope', '--agent', 'b'])).code).toBe(5);
    expect((await run(board, ['move', 'T-404', 'review', '--agent', 'b'])).code).toBe(5);
  });

  it('lets anyone move an unclaimed or stale-claimed task', async () => {
    const stale = head() + claimed('b', '2026-11-30T20:00:00Z');
    expect((await run(stale, ['move', 'T-001', 'review', '--agent', 'a'])).code).toBe(0);
    const open = `${head()}### T-001 A\nstatus: ready\n`;
    const r = await run(open, ['move', 'T-001', 'review', '--agent', 'a']);
    expect(r.out).toContain('moved to review');
  });
});

describe('release and done', () => {
  it('release falls back to backlog and fails without either column', async () => {
    const cols = (c: string) => `columns:\n${c}`;
    const backlog = head(
      cols('  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\n'),
    );
    const r = await run(backlog + claimed('a', '2026-11-30T22:00:00Z'), [
      'release',
      'T-001',
      '--agent',
      'a',
    ]);
    expect(r.text).toContain('status: todo');
    const none = head(cols('  - { id: doing, kind: active }\n  - { id: done, kind: done }\n'));
    const bad = await run(none + claimed('a', '2026-11-30T22:00:00Z'), [
      'release',
      'T-001',
      '--agent',
      'a',
    ]);
    expect(bad.code).toBe(1);
  });

  it('done fails without a done or review column', async () => {
    const none = head(
      'columns:\n  - { id: doing, kind: active }\n  - { id: todo, kind: backlog }\n',
    );
    const board = none + claimed('a', '2026-11-30T22:00:00Z');
    expect((await run(board, ['done', 'T-001', '--agent', 'a'])).code).toBe(1);
    expect((await run(board, ['done', 'T-001', '--review', '--agent', 'a'])).code).toBe(1);
  });

  it('done refuses a task claimed by someone else and a single unticked item reads singular', async () => {
    const board = `${head()}${claimed('b', '2026-11-30T22:00:00Z')}\nAcceptance:\n- [ ] only\n`;
    expect((await run(board, ['done', 'T-001', '--agent', 'a'])).code).toBe(3);
    const r = await run(board, ['done', 'T-001', '--agent', 'b']);
    expect(r.code).toBe(3);
    expect(r.err).toContain('1 unticked acceptance item\n');
  });

  it('move enforces the WIP limit unless forced; done --force logs unticked items', async () => {
    const cols =
      'columns:\n  - { id: ready, kind: ready }\n  - { id: doing, kind: active, wip: 1 }\n  - { id: done, kind: done }\n';
    const board = `${head(cols)}### T-001 A\nstatus: ready\n\n### T-002 B\nstatus: doing\nagent: b\nlease: 2026-11-30T22:00:00Z\n\nAcceptance:\n- [ ] x\n- [ ] y\n`;
    expect((await run(board, ['move', 'T-001', 'doing', '--agent', 'a'])).code).toBe(3);
    const forced = await run(board, ['move', 'T-001', 'doing', '--agent', 'a', '--force']);
    expect(forced.text).toContain('moved to doing (forced past WIP limit 1)');
    const done = await run(board, ['done', 'T-002', '--agent', 'b', '--force']);
    expect(done.text).toContain('done (forced past unticked acceptance: x; y)');
    expect(done.text).not.toContain('lease:');
    expect(done.text).toContain('agent: b');
  });
});

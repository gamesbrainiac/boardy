import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from '../program.js';

const head = (extra = '') => `---\nboardy: 1\ntitle: Plan\n${extra}---\n\n`;

async function run(board: string, args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), 'boardy-claim-'));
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

describe('claim', () => {
  it('uses the 30m default lease and refreshes its own claim', async () => {
    const board = `${head()}### T-001 A\nstatus: doing\nagent: a\nlease: 2026-11-30T21:01:00Z\n`;
    const r = await run(board, ['claim', 'T-001', '--agent', 'a']);
    expect(r.code).toBe(0);
    expect(r.text).toContain('lease: 2026-11-30T21:30:00Z');
    expect(r.out).toContain('claimed by a');
  });

  it('rejects a done task, an unknown task, and a WIP overflow', async () => {
    const done = `${head()}### T-001 A\nstatus: done\n`;
    expect((await run(done, ['claim', 'T-001', '--agent', 'a'])).code).toBe(3);
    expect((await run(done, ['claim', 'T-404', '--agent', 'a'])).code).toBe(5);
    const wip = `${head('columns:\n  - { id: todo, kind: ready }\n  - { id: doing, kind: active, wip: 1 }\n')}### T-001 A\nstatus: todo\n\n### T-002 B\nstatus: doing\nagent: b\nlease: 2026-11-30T22:00:00Z\n`;
    const r = await run(wip, ['claim', 'T-001', '--agent', 'a']);
    expect(r.code).toBe(3);
    expect(r.err).toContain('WIP');
  });

  it('names the blockers of a blocked task and reclaims stale claims', async () => {
    const blocked = `${head()}### T-001 A\nstatus: ready\n\n### T-002 B\nstatus: ready\ndepends: T-001\n`;
    const b = await run(blocked, ['claim', 'T-002', '--agent', 'a']);
    expect(b.code).toBe(3);
    expect(b.err).toContain('T-001');
    const stale = `${head()}### T-001 A\nstatus: doing\nagent: a\nlease: 2026-11-30T20:00:00Z\n`;
    const s = await run(stale, ['claim', 'T-001', '--agent', 'b', '--json']);
    expect(s.code).toBe(0);
    expect(JSON.parse(s.out).data.reclaimedFrom).toBe('a');
  });

  it('fails when the board has no active column', async () => {
    const board = `${head('columns:\n  - { id: todo, kind: ready }\n')}### T-001 A\nstatus: todo\n`;
    expect((await run(board, ['claim', 'T-001', '--agent', 'a'])).code).toBe(1);
  });
});

describe('heartbeat', () => {
  const claimed = `${head()}### T-001 A\nstatus: doing\nagent: a\nlease: 2026-11-30T21:05:00Z\n`;

  it('extends the lease and prints it', async () => {
    const r = await run(claimed, ['heartbeat', 'T-001', '--agent', 'a']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('2026-11-30T21:30:00Z');
  });

  it('rejects non-owners, unclaimed tasks and unknown tasks', async () => {
    expect((await run(claimed, ['heartbeat', 'T-001', '--agent', 'b'])).code).toBe(3);
    const free = `${head()}### T-001 A\nstatus: ready\n`;
    expect((await run(free, ['heartbeat', 'T-001', '--agent', 'a'])).code).toBe(3);
    expect((await run(claimed, ['heartbeat', 'T-404', '--agent', 'a'])).code).toBe(5);
  });
});

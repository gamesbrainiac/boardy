import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from '../program.js';
import { slugify } from './init.js';

function run(cwd: string, args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  return runCli(['node', 'boardy', ...args], {
    stdout: { write: (s) => out.push(s) },
    stderr: { write: (s) => err.push(s) },
    env: {},
    cwd,
  }).then((code) => ({ code, out: out.join(''), err: err.join('') }));
}

const tmp = () => mkdtempSync(join(tmpdir(), 'boardy-iv-'));

describe('init', () => {
  it('slugifies the title for the default file name', async () => {
    const cwd = tmp();
    expect((await run(cwd, ['init', '--title', 'My Plan!'])).code).toBe(0);
    expect(readFileSync(join(cwd, 'my-plan.board.md'), 'utf8')).toContain('boardy: 1');
    expect(slugify('***')).toBe('');
  });

  it('defaults to board.board.md and honours --file', async () => {
    const cwd = tmp();
    expect((await run(cwd, ['init'])).code).toBe(0);
    expect((await run(cwd, ['init', '--file', 'x.board.md'])).code).toBe(0);
    expect(readFileSync(join(cwd, 'x.board.md'), 'utf8')).toContain('title: Board');
    expect((await run(cwd, ['init'])).code).toBe(2);
  });

  it('reports an unwritable path as a usage error', async () => {
    expect((await run(tmp(), ['init', 'no/such/dir/a.board.md'])).code).toBe(2);
  });
});

describe('validate', () => {
  it('emits JSON for errors and for clean boards', async () => {
    const cwd = tmp();
    writeFileSync(join(cwd, 'a.board.md'), '---\nboardy: 1\n---\n\n### T-1 x\ndepends: T-9\n');
    const bad = await run(cwd, ['validate', '--json']);
    expect(bad.code).toBe(1);
    expect(JSON.parse(bad.out).ok).toBe(false);
    await run(cwd, ['init', 'ok.board.md']);
    const ok = await run(cwd, ['validate', '--json', '--file', 'ok.board.md']);
    expect(ok.code).toBe(0);
    const text = await run(cwd, ['validate', '--file', 'a.board.md']);
    expect(text.code).toBe(1);
    expect(text.out).toMatch(/a\.board\.md:6:\d+ BD031 error/);
    await run(cwd, ['init', '--title', 'Odd: "title"', 'q.board.md']);
    expect((await run(cwd, ['validate', '--file', 'q.board.md'])).out).toBe('');
    expect(JSON.parse(ok.out).ok).toBe(true);
  });
});

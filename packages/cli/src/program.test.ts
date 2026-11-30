import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveAgent, resolveBoardPath } from './discovery.js';
import { CliError, ExitCode, toCliError } from './errors.js';
import { createProgram, runCli, VERSION } from './program.js';
import { createReporter } from './reporter.js';

const sink = () => {
  const chunks: string[] = [];
  return { write: (s: string) => chunks.push(s), text: () => chunks.join('') };
};

async function run(args: string[]) {
  const stdout = sink();
  const stderr = sink();
  const code = await runCli(['node', 'boardy', ...args], { stdout, stderr, env: {}, cwd: '/' });
  return { code, out: stdout.text(), err: stderr.text() };
}

describe('createProgram', () => {
  it('reports the placeholder version', () => {
    const program = createProgram();
    expect(program.version()).toBe(VERSION);
    expect(program.name()).toBe('boardy');
  });
});

describe('runCli', () => {
  it('exits 0 for --help and --version', async () => {
    expect((await run(['--help'])).code).toBe(0);
    expect((await run(['--version'])).out).toContain(VERSION);
  });
  it('exits 2 for unknown commands and options', async () => {
    const r = await run(['frobnicate']);
    expect(r.code).toBe(2);
    expect(r.err).toContain('unknown command');
    const o = await run(['--bogus']);
    expect(o.code).toBe(2);
  });
  it('reports usage errors as JSON on stdout only', async () => {
    const r = await run(['frobnicate', '--json']);
    expect(r.code).toBe(2);
    expect(r.err).toBe('');
    const doc = JSON.parse(r.out);
    expect(doc).toMatchObject({ ok: false, command: 'frobnicate', error: { code: 'usage' } });
  });
});

describe('errors', () => {
  it('maps codes to exit codes', () => {
    const map = { validation: 1, usage: 2, conflict: 3, lock_timeout: 4, not_found: 5 } as const;
    for (const [code, exit] of Object.entries(map)) {
      expect(new CliError(code as keyof typeof map, 'x').exitCode).toBe(exit);
    }
    expect(ExitCode.ok).toBe(0);
  });
  it('wraps unknown throwables', () => {
    expect(toCliError(new Error('boom')).message).toBe('boom');
    expect(toCliError('str').message).toBe('str');
    const e = new CliError('conflict', 'c');
    expect(toCliError(e)).toBe(e);
  });
});

describe('reporter', () => {
  it('prints text and JSON success', () => {
    const t = { stdout: sink(), stderr: sink() };
    createReporter({ json: false, ...t }).success('list', {}, 'hello');
    createReporter({ json: false, ...t }).success('list', {}, '');
    expect(t.stdout.text()).toBe('hello\n');
    const j = { stdout: sink(), stderr: sink() };
    createReporter({ json: true, ...j }).success('show', { task: { id: 'T-001' } }, 'ignored', [
      { code: 'BD112', severity: 'warning', message: 'w' },
    ]);
    const doc = JSON.parse(j.stdout.text());
    expect(doc).toMatchObject({ ok: true, data: { task: { id: 'T-001' } } });
    expect(doc.diagnostics).toHaveLength(1);
  });
  it('prints text failures with details and diagnostics to stderr', () => {
    const t = { stdout: sink(), stderr: sink() };
    createReporter({ json: false, ...t }).failure(
      'x',
      new CliError('usage', 'bad', ['a.board.md']),
      [
        { code: 'BD031', severity: 'error', message: 'm', line: 4 },
        { code: 'BD112', severity: 'warning', message: 'w' },
      ],
    );
    expect(t.stdout.text()).toBe('');
    expect(t.stderr.text()).toContain('  a.board.md');
    expect(t.stderr.text()).toContain('BD031 error line 4: m');
  });
  it('prints JSON failures with diagnostics', () => {
    const j = { stdout: sink(), stderr: sink() };
    createReporter({ json: true, ...j }).failure('x', new CliError('conflict', 'c'), [
      { code: 'BD031', severity: 'error', message: 'm' },
    ]);
    expect(JSON.parse(j.stdout.text())).toMatchObject({ ok: false, error: { code: 'conflict' } });
  });
  it('ships a schema describing the output shape', () => {
    const schema = JSON.parse(
      readFileSync(new URL('../../../schema/cli-output.schema.json', import.meta.url), 'utf8'),
    );
    expect(schema.required).toEqual(['ok', 'command']);
  });
});

describe('discovery', () => {
  const dir = () => mkdtempSync(join(tmpdir(), 'boardy-'));
  it('finds the single board in cwd', () => {
    const cwd = dir();
    writeFileSync(join(cwd, 'plan.board.md'), '');
    expect(resolveBoardPath({ env: {}, cwd })).toBe(join(cwd, 'plan.board.md'));
  });
  it('prefers --file over BOARDY_FILE over cwd', () => {
    const cwd = dir();
    expect(resolveBoardPath({ file: 'b.board.md', env: { BOARDY_FILE: 'a.board.md' }, cwd })).toBe(
      join(cwd, 'b.board.md'),
    );
    expect(resolveBoardPath({ env: { BOARDY_FILE: 'a.board.md' }, cwd })).toBe(
      join(cwd, 'a.board.md'),
    );
  });
  it('rejects ambiguous and missing boards with candidates', () => {
    const cwd = dir();
    expect(() => resolveBoardPath({ env: {}, cwd })).toThrow(/no board found/);
    writeFileSync(join(cwd, 'a.board.md'), '');
    writeFileSync(join(cwd, 'b.board.md'), '');
    try {
      resolveBoardPath({ env: {}, cwd });
      expect.unreachable();
    } catch (e) {
      expect((e as CliError).exitCode).toBe(2);
      expect((e as CliError).details).toEqual(['a.board.md', 'b.board.md']);
    }
  });
  it('resolves agent identity', () => {
    expect(resolveAgent({ env: { BOARDY_AGENT: 'backend-1' } })).toBe('backend-1');
    expect(resolveAgent({ agent: 'a', env: { BOARDY_AGENT: 'b' } })).toBe('a');
    expect(() => resolveAgent({ env: {} })).toThrow(/BOARDY_AGENT/);
    expect(() => resolveAgent({ agent: 'Bad Id', env: {} })).toThrow(/invalid agent id/);
  });
});

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runCli } from './program.js';

/** Doc test for docs/cli.md (task 4.6): every command is documented, every example runs as written. */

const repoRoot = resolve(import.meta.dirname, '../../..');
const doc = readFileSync(resolve(repoRoot, 'docs/cli.md'), 'utf8');
const NOW = '2026-11-30T21:00:00Z';
const BUDGET_MS = 150;

const sink = () => {
  const chunks: string[] = [];
  return { write: (s: string) => chunks.push(s), text: () => chunks.join('') };
};

/** Splits a shell line into words; double or single quotes group a phrase. */
function tokenize(line: string): string[] {
  return [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

interface Example {
  line: string;
  args: string[];
  env: Record<string, string>;
  exit: number;
}

/** Every line of every `sh` block, in document order. `# exit N` states the expected code. */
function examples(markdown: string): Example[] {
  const out: Example[] = [];
  for (const block of markdown.matchAll(/^```sh\n([\s\S]*?)^```$/gm)) {
    for (const raw of (block[1] ?? '').split('\n')) {
      const line = raw.trim();
      if (line === '') continue;
      const m = line.match(/^(.*?)\s*#\s*exit\s+(\d+)$/);
      const words = tokenize(m ? (m[1] ?? '') : line);
      const env: Record<string, string> = {};
      while (words.length > 0 && /^[A-Z_]+=/.test(words[0] ?? '')) {
        const [key, ...rest] = (words.shift() ?? '').split('=');
        env[key ?? ''] = rest.join('=');
      }
      if (words[0] !== 'boardy') throw new Error(`docs/cli.md: not a boardy example: ${line}`);
      out.push({ line, args: words.slice(1), env, exit: m ? Number(m[2]) : 0 });
    }
  }
  return out;
}

/** Command names from `boardy --help`, which is the list commander actually registered. */
async function registeredCommands(): Promise<string[]> {
  const out = sink();
  await runCli(['node', 'boardy', '--help'], {
    stdout: out,
    stderr: sink(),
    env: {},
    cwd: tmpdir(),
  });
  const lines = out.text().split('\n');
  const names: string[] = [];
  for (const line of lines.slice(lines.indexOf('Commands:') + 1)) {
    if (line.trim() === '') break;
    const m = line.match(/^ {2}(\S+)/);
    if (m && m[1] !== 'help') names.push(m[1] as string);
  }
  return names;
}

/** A 500-task board in the shape `boardy init` writes, for the cold-start benchmark. */
function bigBoard(count: number): string {
  const tasks = Array.from({ length: count }, (_, i) => {
    const id = `T-${String(i + 1).padStart(4, '0')}`;
    return `### ${id} Task ${i + 1}\nstatus: ready\npriority: medium\ngroup: g${i % 5}\n`;
  });
  return [
    '---',
    'boardy: 1',
    'title: Bench',
    'columns:',
    '  - { id: backlog, kind: backlog }',
    '  - { id: ready, kind: ready }',
    '  - { id: doing, kind: active }',
    '  - { id: review, kind: review }',
    '  - { id: done, kind: done }',
    '  - { id: cancelled, kind: cancelled }',
    '---',
    '',
    ...tasks,
  ].join('\n');
}

describe('docs/cli.md', () => {
  it('has a "## boardy <cmd>" section for every registered command', async () => {
    const commands = await registeredCommands();
    expect(commands.length).toBeGreaterThanOrEqual(14);
    const missing = commands.filter((c) => !new RegExp(`^## boardy ${c}$`, 'm').test(doc));
    expect(missing, 'commands with no "## boardy <cmd>" section').toEqual([]);
  });

  it('runs every example as written, with the stated exit code', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'boardy-doc-'));
    copyFileSync(resolve(repoRoot, 'examples/minimal.board.md'), join(dir, 'plan.board.md'));
    const list = examples(doc);
    expect(list.length).toBeGreaterThan(30);
    for (const ex of list) {
      const out = sink();
      const err = sink();
      const code = await runCli(['node', 'boardy', ...ex.args], {
        stdout: out,
        stderr: err,
        env: { BOARDY_NOW: NOW, ...ex.env },
        cwd: dir,
      });
      const detail = `${ex.line}\n${err.text()}${out.text()}`;
      expect(code, detail).toBe(ex.exit);
      if (ex.args.includes('--json')) {
        const json = JSON.parse(out.text()) as { ok: boolean; command: string };
        expect(json.ok, detail).toBe(ex.exit === 0);
        expect(typeof json.command, detail).toBe('string');
      }
    }
  });
});

describe('cold start', () => {
  it(`lists a 500-task board in under ${BUDGET_MS}ms (median of 7)`, () => {
    const cli = fileURLToPath(new URL('../dist/boardy.js', import.meta.url));
    expect(existsSync(cli), 'build the CLI first: pnpm --filter @agentboardy/cli build').toBe(true);
    const dir = mkdtempSync(join(tmpdir(), 'boardy-bench-'));
    writeFileSync(join(dir, 'bench.board.md'), bigBoard(500));
    const env = { PATH: process.env.PATH ?? '', BOARDY_NOW: NOW };
    const samples: number[] = [];
    for (let i = 0; i < 7; i++) {
      const started = performance.now();
      const res = spawnSync(process.execPath, [cli, '--json', 'list'], { cwd: dir, env });
      samples.push(performance.now() - started);
      expect(res.status, res.stderr.toString()).toBe(0);
      if (i === 0) {
        const json = JSON.parse(res.stdout.toString()) as { data: { tasks: unknown[] } };
        expect(json.data.tasks.length).toBe(500);
      }
    }
    const median = [...samples].sort((a, b) => a - b)[3] as number;
    expect(median, `median ${median.toFixed(1)}ms`).toBeLessThan(BUDGET_MS);
  });
});

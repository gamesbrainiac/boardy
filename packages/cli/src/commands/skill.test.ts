import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildProgram, runCli } from '../program.js';
import { createReporter } from '../reporter.js';
import { readBundledSkill } from './skill.js';

async function run(cwd: string, args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCli(['node', 'boardy', ...args], {
    stdout: { write: (s) => out.push(s) },
    stderr: { write: (s) => err.push(s) },
    env: {},
    cwd,
  });
  return { code, out: out.join(''), err: err.join('') };
}

const tmp = () => mkdtempSync(join(tmpdir(), 'boardy-skill-'));

describe('skill install', () => {
  it('creates, keeps and updates the skill', async () => {
    const cwd = tmp();
    const file = join(cwd, '.claude/skills/boardy/SKILL.md');
    const status = async (...args: string[]) =>
      JSON.parse((await run(cwd, ['skill', 'install', '--json', ...args])).out).data.status;
    expect(await status()).toBe('created');
    expect(readFileSync(file, 'utf8')).toBe(readBundledSkill());
    expect(await status()).toBe('unchanged');
    writeFileSync(file, 'edited');
    expect((await run(cwd, ['skill', 'install'])).code).toBe(2);
    expect(readFileSync(file, 'utf8')).toBe('edited');
    expect(await status('--force')).toBe('updated');
    expect(readFileSync(file, 'utf8')).toBe(readBundledSkill());
  });

  it('reports an unwritable target as a usage error', async () => {
    const cwd = tmp();
    writeFileSync(join(cwd, 'file'), '');
    const res = await run(cwd, ['skill', 'install', '--dir', 'file']);
    expect(res.code).toBe(2);
    expect(res.err).toContain('cannot install');
    mkdirSync(join(cwd, 'skills/boardy/SKILL.md'), { recursive: true });
    expect((await run(cwd, ['skill', 'install', '--dir', 'skills'])).code).toBe(2);
  });
});

describe('the bundled skill', () => {
  const skill = readBundledSkill();

  it('has the frontmatter that agents load skills by', () => {
    const [, name, description] = skill.match(/^---\n+name: (.+)\ndescription: (.+)\n---\n/) ?? [];
    expect(name).toBe('boardy');
    // Longer descriptions are rejected by the Agent Skills format.
    expect(description?.length).toBeLessThanOrEqual(1024);
    expect(description).not.toContain(': ');
  });

  it('names only commands and options that exist', () => {
    const io = { stdout: { write: () => {} }, stderr: { write: () => {} }, env: {}, cwd: '.' };
    const program = buildProgram(io, createReporter({ json: false, ...io }), { code: 0 });
    const uses = [...skill.matchAll(/^ *boardy .+|`(boardy [^`]+)`/gm)].map((m) => m[1] ?? m[0]);
    expect(uses.length).toBeGreaterThan(15);
    for (const use of uses) {
      let command = program;
      for (const word of use.trim().split(' ').slice(1)) {
        const next = command.commands.find((c) => c.name() === word);
        if (!next) break;
        command = next;
      }
      if (!use.includes('boardy --')) expect(command, use).not.toBe(program);
      expect(command.commands.length === 0 || command === program, use).toBe(true);
      const options = [...program.options, ...command.options].map((o) => o.long);
      for (const [option] of use.matchAll(/--[a-z]+/g)) expect(options, use).toContain(option);
    }
  });
});

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';

export const DEFAULT_SKILLS_DIR = '.claude/skills';
const SKILL = 'boardy/SKILL.md';

/** The bundled skill: `dist/skills` in the built CLI, the repository's `skills` when run from source. */
export function readBundledSkill(): string {
  const built = new URL(`./skills/${SKILL}`, import.meta.url);
  const source = new URL(`../../../../skills/${SKILL}`, import.meta.url);
  return readFileSync(fileURLToPath(existsSync(built) ? built : source), 'utf8');
}

/** `boardy skill install`: writes the bundled skill, keeping local edits unless forced. */
export function runSkillInstall(
  opts: { dir?: string | undefined; force?: boolean | undefined },
  io: RunIo,
  reporter: Reporter,
): void {
  const name = join(opts.dir ?? DEFAULT_SKILLS_DIR, SKILL);
  const file = resolve(io.cwd, name);
  const skill = readBundledSkill();
  let status: 'created' | 'updated' | 'unchanged' = 'created';
  try {
    if (existsSync(file)) {
      status = readFileSync(file, 'utf8') === skill ? 'unchanged' : 'updated';
    }
    if (status === 'created' || (status === 'updated' && opts.force)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, skill);
    }
  } catch (err) {
    throw usageError(`cannot install ${name}: ${(err as Error).message}`);
  }
  if (status === 'updated' && !opts.force) {
    throw usageError(`${name} differs from the bundled skill; pass --force to replace it`);
  }
  reporter.success('skill install', { file, status }, `${status} ${name}`);
}

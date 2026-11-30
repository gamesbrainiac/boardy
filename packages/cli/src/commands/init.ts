import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_COLUMNS } from '@boardy/core';
import { usageError } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';

/** Lower-case, hyphen-separated slug of a title ("" when nothing usable remains). */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The text of a minimal valid board with the default columns. */
export function boardTemplate(title: string): string {
  const columns = DEFAULT_COLUMNS.map((c) => `  - { id: ${c.id}, kind: ${c.kind} }`).join('\n');
  return `---\nboardy: 1\ntitle: ${/^[A-Za-z0-9][\w .-]*$/.test(title) && !/\s$/.test(title) ? title : JSON.stringify(title)}\ncolumns:\n${columns}\n---\n`;
}

/** `boardy init [file] [--title t]`: creates a board, never overwriting an existing file. */
export function runInit(
  file: string | undefined,
  opts: { title?: string | undefined },
  io: RunIo,
  reporter: Reporter,
): void {
  const title = opts.title ?? 'Board';
  const name = file ?? `${(opts.title && slugify(opts.title)) || 'board'}.board.md`;
  const path = resolve(io.cwd, name);
  try {
    writeFileSync(path, boardTemplate(title), { flag: 'wx' });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      throw usageError(`${name} already exists; refusing to overwrite`);
    }
    throw usageError(`cannot create ${name}: ${(err as Error).message}`);
  }
  reporter.success('init', { file: path }, `created ${name}`);
}

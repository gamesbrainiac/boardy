/**
 * The Board model and the `parse` / `serialize` pair. A Board is an immutable view over its
 * CST: semantic properties (title, columns, tasks) are derived from spans, and `serialize`
 * only ever concatenates the CST's lines, so an unmodified board round-trips byte-for-byte.
 */

import {
  type AgentInfo,
  COLUMN_KINDS,
  type Column,
  type ColumnKind,
  DEFAULT_COLUMNS,
} from './columns.js';
import { type Cst, findFrontmatter, tokenize } from './cst.js';
import { createDiagnostic, type Diagnostic } from './diagnostics.js';
import { type Frontmatter, readFrontmatter } from './frontmatter.js';
import { joinLines, splitLines } from './lines.js';
import { readTasks, type Task } from './tasks.js';

export type { AgentInfo, Column, ColumnKind, Task };
export { COLUMN_KINDS, DEFAULT_COLUMNS };

export interface Board {
  /** The concrete syntax tree: source lines and structural spans. */
  readonly cst: Cst;
  /** Parsed frontmatter, or `undefined` when missing (BD001). */
  readonly frontmatter: Frontmatter | undefined;
  /** Declared major format version, when readable. */
  readonly version: number | undefined;
  readonly title: string | undefined;
  readonly columns: readonly Column[];
  /** The `agents` registry (empty when absent). */
  readonly agents: ReadonlyMap<string, AgentInfo>;
  /** Tasks in document order; empty when the document is not a usable board (BD001/BD002). */
  readonly tasks: readonly Task[];
  /** Diagnostics found while parsing (validation adds more). */
  readonly diagnostics: Diagnostic[];
}

/**
 * Parse a `.board.md` document. Never throws: problems are reported in `diagnostics`, and
 * every document (board or not) keeps its exact bytes for `serialize`.
 */
export function parse(text: string): Board {
  const lines = splitLines(text);
  const located = findFrontmatter(lines);
  if (located === undefined || located === 'unclosed') {
    const detail =
      located === 'unclosed'
        ? 'the opening "---" on line 1 is never closed'
        : 'line 1 is not "---"';
    return {
      cst: tokenize(lines, undefined, { structure: false }),
      frontmatter: undefined,
      version: undefined,
      title: undefined,
      columns: DEFAULT_COLUMNS,
      agents: new Map(),
      tasks: [],
      diagnostics: [createDiagnostic('BD001', { line: 1, column: 1 }, { detail })],
    };
  }

  const { frontmatter, version, diagnostics, fatal } = readFrontmatter(lines, located);
  const cst = tokenize(lines, located, { structure: !fatal });
  const { data } = frontmatter;
  const { tasks, diagnostics: taskDiagnostics } = fatal
    ? { tasks: [], diagnostics: [] }
    : readTasks(cst);
  return {
    cst,
    frontmatter,
    version,
    title: typeof data.title === 'string' ? data.title : undefined,
    columns: frontmatter.columns,
    agents: frontmatter.agents,
    tasks,
    diagnostics: [...diagnostics, ...taskDiagnostics],
  };
}

/** Serialize a board back to text: its lines with their original terminators. */
export function serialize(board: Board): string {
  return joinLines(board.cst.lines);
}

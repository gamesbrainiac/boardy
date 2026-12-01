/**
 * Minimal-diff mutations. Each function is pure: it edits a copy of the board's line array
 * (only the lines the mutation semantically affects) and re-parses the result, so the
 * returned Board is always fully consistent with its text and the input is never mutated.
 *
 * Diff guarantees (line-based, comparing text and terminator):
 * - `setField` on an existing field rewrites only that line's value, keeping the key's
 *   spacing style, any trailing whitespace and the line's terminator.
 * - `setField` on an absent field inserts exactly one line at its canonical position in the
 *   field block, terminated with the document's dominant line ending. Two documented edge
 *   cases add a second changed line:
 *   1. Separator: when the lines under the heading are description text with no `key:`
 *      line (the parser reads them as a field block), the field is inserted directly after
 *      the heading followed by one blank line, so it does not merge with that text.
 *   2. Final newline: when the new line is appended after the document's last line and
 *      that line has no terminator, it gains one (the new line then ends the document
 *      without a terminator, preserving the "no final newline" style).
 * - `removeField` deletes exactly one line (the first occurrence of the key).
 */

import { type Board, parse } from './board.js';
import type { FieldLineSpan, TaskSpan } from './cst.js';
import { joinLines, type Line, type LineEnding } from './lines.js';

/** Recognised fields in canonical order; unknown keys are placed after all of them. */
export const CANONICAL_FIELD_ORDER = [
  'status',
  'agent',
  'lease',
  'depends',
  'group',
  'priority',
  'tags',
  'created',
  'updated',
] as const;

export type MutationErrorCode =
  | 'unknown-task'
  | 'invalid-key'
  | 'invalid-value'
  | 'invalid-index'
  | 'duplicate-id'
  | 'invalid-agent-id'
  | 'invalid-token-count'
  | 'unsupported-yaml';

/** Thrown when a mutation's arguments cannot produce a valid edit. */
export class MutationError extends Error {
  readonly code: MutationErrorCode;
  constructor(code: MutationErrorCode, message: string) {
    super(message);
    this.name = 'MutationError';
    this.code = code;
  }
}

const FIELD_KEY = /^[a-z][a-z0-9_-]*$/;

function requireKey(key: string): void {
  if (!FIELD_KEY.test(key)) {
    throw new MutationError(
      'invalid-key',
      `invalid field key "${key}": must match [a-z][a-z0-9_-]*`,
    );
  }
}

/** The first task with `taskId` (the one the parser's lookups resolve to). */
function requireTask(board: Board, taskId: string): TaskSpan {
  const span = board.cst.tasks.find((t) => t.id === taskId);
  if (!span) throw new MutationError('unknown-task', `no task with id "${taskId}"`);
  return span;
}

/** The first field line for `key`; later duplicates are ignored by the parser too. */
function findField(span: TaskSpan, key: string): FieldLineSpan | undefined {
  return span.fields.find((f) => f.key === key);
}

/** The most frequent line terminator; ties go to the one that appears first. LF if none. */
export function dominantNewline(lines: readonly Line[]): Exclude<LineEnding, ''> {
  const counts = new Map<Exclude<LineEnding, ''>, number>();
  let best: Exclude<LineEnding, ''> = '\n';
  let bestCount = 0;
  for (const { eol } of lines) {
    if (eol === '') continue;
    const n = (counts.get(eol) ?? 0) + 1;
    counts.set(eol, n);
    if (n > bestCount) {
      best = eol;
      bestCount = n;
    }
  }
  return best;
}

function rank(key: string): number {
  const i = (CANONICAL_FIELD_ORDER as readonly string[]).indexOf(key);
  return i < 0 ? CANONICAL_FIELD_ORDER.length : i;
}

/** Rewrite the value of an existing field line, keeping its key, spacing and trailing text. */
function replaceValue(text: string, field: FieldLineSpan, value: string): string {
  const start = (field.valueColumn as number) - 1;
  const old = field.value as string;
  const prefix = text.slice(0, start);
  if (value === '') return prefix.trimEnd();
  const trailing = text.slice(start + old.length);
  // An empty value leaves no evidence of the spacing style: use the canonical single space.
  const sep = old === '' && prefix.endsWith(':') ? ' ' : '';
  return `${prefix}${sep}${value}${trailing}`;
}

/** Where a new `key` line goes: before the first keyed line that sorts after it. */
function insertionPoint(span: TaskSpan, key: string): number {
  const keyed = span.fields.filter((f) => f.key !== null);
  const after = keyed.find((f) => rank(f.key as string) > rank(key));
  if (after) return after.line;
  const last = keyed[keyed.length - 1];
  return last ? last.line + 1 : span.heading + 1;
}

function reparse(lines: readonly Line[]): Board {
  return parse(joinLines(lines));
}

/**
 * Set `key` to `value` on task `taskId`, returning a new Board. An existing field (its first
 * occurrence) has only its value rewritten; an absent field is inserted at its canonical
 * position (see the module comment for the two edge cases that change a second line).
 * `value` is trimmed and must not contain line breaks.
 *
 * @throws {MutationError} `unknown-task`, `invalid-key` or `invalid-value`.
 */
export function setField(board: Board, taskId: string, key: string, value: string): Board {
  requireKey(key);
  if (/[\r\n]/.test(value)) {
    throw new MutationError('invalid-value', `value for "${key}" must be a single line`);
  }
  const v = value.trim();
  const span = requireTask(board, taskId);
  const lines = [...board.cst.lines];

  const field = findField(span, key);
  if (field) {
    const line = lines[field.line] as Line;
    const text = replaceValue(line.text, field, v);
    if (text === line.text) return board;
    lines[field.line] = { text, eol: line.eol };
    return reparse(lines);
  }

  const nl = dominantNewline(lines);
  const newLine: Line = { text: v === '' ? `${key}:` : `${key}: ${v}`, eol: nl };
  const keyless = span.fields.length > 0 && span.fields.every((f) => f.key === null);
  if (keyless) {
    // Edge case 1: description text sits directly under the heading.
    lines.splice(span.heading + 1, 0, newLine, { text: '', eol: nl });
    return reparse(lines);
  }

  const at = insertionPoint(span, key);
  const prev = lines[at - 1] as Line;
  if (at === lines.length && prev.eol === '') {
    // Edge case 2: appending after a last line that has no terminator.
    lines[at - 1] = { text: prev.text, eol: nl };
    lines.push({ text: newLine.text, eol: '' });
  } else {
    lines.splice(at, 0, newLine);
  }
  return reparse(lines);
}

/**
 * Remove `key` from task `taskId` by deleting the line of its first occurrence, returning a
 * new Board. Returns the input board unchanged when the task has no such field.
 *
 * @throws {MutationError} `unknown-task` or `invalid-key`.
 */
export function removeField(board: Board, taskId: string, key: string): Board {
  requireKey(key);
  const field = findField(requireTask(board, taskId), key);
  if (!field) return board;
  const lines = [...board.cst.lines];
  lines.splice(field.line, 1);
  return reparse(lines);
}

/** Insert `texts` as new lines at `at` using `nl`, keeping a final line without terminator. */
function insertLines(lines: Line[], at: number, texts: readonly string[], nl: Line['eol']): void {
  const prev = lines[at - 1];
  if (at === lines.length && prev !== undefined && prev.eol === '') {
    lines[at - 1] = { text: prev.text, eol: nl };
    lines.push(...texts.map((text, i) => ({ text, eol: i === texts.length - 1 ? '' : nl })));
  } else {
    lines.splice(at, 0, ...texts.map((text) => ({ text, eol: nl })));
  }
}

const AGENT_ID = /^[a-z0-9][a-z0-9_-]*$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const TASK_ID = /^[A-Za-z][A-Za-z0-9]*-[0-9]+$/;

export interface LogEntryInput {
  /** ISO-8601 UTC timestamp ending in `Z`. */
  readonly timestamp: string;
  /** Agent id matching `[a-z0-9][a-z0-9_-]*`. */
  readonly agent: string;
  /** Single-line, non-empty message. */
  readonly message: string;
}

/**
 * Append `- <timestamp> <agent>: <message>` to the end of the task's Log section, creating
 * `Log:` (after one blank separator line when needed) at the end of the task when absent.
 * Only lines of that task change, apart from a last line without terminator gaining one.
 *
 * @throws {MutationError} `unknown-task` or `invalid-value` (agent, timestamp, message).
 */
export function appendLog(board: Board, taskId: string, entry: LogEntryInput): Board {
  const span = requireTask(board, taskId);
  if (!AGENT_ID.test(entry.agent)) {
    throw new MutationError('invalid-value', `invalid agent id "${entry.agent}"`);
  }
  if (!ISO_UTC.test(entry.timestamp)) {
    throw new MutationError(
      'invalid-value',
      `invalid timestamp "${entry.timestamp}": expected ISO-8601 UTC like 2026-11-30T21:04:00Z`,
    );
  }
  const message = entry.message.trim();
  if (message === '' || /[\r\n]/.test(message)) {
    throw new MutationError('invalid-value', 'log message must be a non-empty single line');
  }
  const text = `- ${entry.timestamp} ${entry.agent}: ${message}`;
  const lines = [...board.cst.lines];
  const nl = dominantNewline(lines);

  if (span.log) {
    const end = span.log.range.end;
    // An indented line right after the section would become the entry's continuation.
    const swallowed = /^[ \t]+\S/.test(lines[end]?.text ?? '');
    insertLines(lines, end, swallowed ? [text, ''] : [text], nl);
    return reparse(lines);
  }
  let at = span.range.end;
  while (at > span.heading + 1 && (lines[at - 1] as Line).text.trim() === '') at--;
  const needsBlank = (lines[at - 1] as Line).text.trim() !== '';
  insertLines(lines, at, needsBlank ? ['', 'Log:', text] : ['Log:', text], nl);
  return reparse(lines);
}

const CHECKBOX_MARK = /^( {0,3}[-*+][ \t]+\[)[ xX](\])/;

/**
 * Flip (or, when `checked` is given, set) the `index`th (0-based) Acceptance checkbox of a
 * task, changing exactly that one character on that one line.
 *
 * @throws {MutationError} `unknown-task` or `invalid-index`.
 */
export function toggleAcceptance(
  board: Board,
  taskId: string,
  index: number,
  checked?: boolean,
): Board {
  requireTask(board, taskId);
  const task = board.tasks.find((t) => t.id === taskId);
  const item = Number.isInteger(index) ? task?.acceptance[index] : undefined;
  if (!task || !item) {
    throw new MutationError('invalid-index', `task "${taskId}" has no acceptance item ${index}`);
  }
  const want = checked ?? !item.checked;
  if (want === item.checked) return board;
  const lines = [...board.cst.lines];
  const line = lines[item.line] as Line;
  const text = line.text.replace(CHECKBOX_MARK, `$1${want ? 'x' : ' '}$2`);
  lines[item.line] = { text, eol: line.eol };
  return reparse(lines);
}

export interface NewTask {
  readonly title: string;
  /** Explicit id; generated from `prefix` (default: `id_prefix`) when absent. */
  readonly id?: string;
  /** Prefix for a generated id; overrides the board's `id_prefix`. */
  readonly prefix?: string;
  /** Field values by key; written in canonical order, unknown keys after the known ones. */
  readonly fields?: Readonly<Record<string, string>>;
}

function nextId(board: Board, override?: string): string {
  const prefix = override ?? board.frontmatter?.idPrefix ?? 'T';
  const suffix = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`);
  let max = 0;
  let width = 0;
  for (const t of board.tasks) {
    const n = suffix.exec(t.id)?.[1];
    if (n === undefined) continue;
    max = Math.max(max, Number(n));
    // Keep the style of the existing ids: `T-012` -> `T-013`, never pad `T-9` -> `T-10`.
    if (n.startsWith('0')) width = Math.max(width, n.length);
  }
  return `${prefix}-${String(max + 1).padStart(width, '0')}`;
}

/**
 * Append a new task at the end of the document: heading, field block in canonical order and
 * a closing blank line, in the document's dominant line ending. A blank line first separates
 * it from a non-blank last line, and a last line without terminator gains one.
 *
 * @throws {MutationError} `invalid-value` (title, id, field value), `invalid-key`, or
 * `duplicate-id` for an explicit id that already exists.
 */
export function addTask(board: Board, task: NewTask): Board {
  const title = task.title.trim();
  if (title === '' || /[\r\n]/.test(title)) {
    throw new MutationError('invalid-value', 'task title must be a non-empty single line');
  }
  const id = task.id ?? nextId(board, task.prefix);
  if (!TASK_ID.test(id)) {
    throw new MutationError('invalid-value', `invalid task id "${id}": expected e.g. T-013`);
  }
  if (board.tasks.some((t) => t.id === id)) {
    throw new MutationError('duplicate-id', `task id "${id}" already exists`);
  }
  const fieldLines = Object.entries(task.fields ?? {})
    .map(([key, raw], order) => {
      requireKey(key);
      if (/[\r\n]/.test(raw)) {
        throw new MutationError('invalid-value', `value for "${key}" must be a single line`);
      }
      const v = raw.trim();
      return { key, order, text: v === '' ? `${key}:` : `${key}: ${v}` };
    })
    .sort((a, b) => rank(a.key) - rank(b.key) || a.order - b.order)
    .map((f) => f.text);

  const lines = [...board.cst.lines];
  const nl = dominantNewline(lines);
  const last = lines[lines.length - 1];
  const texts = [
    ...(last !== undefined && last.text.trim() !== '' ? [''] : []),
    `### ${id} ${title}`,
    ...fieldLines,
    '',
  ];
  insertLines(lines, lines.length, texts, nl);
  // The template ends with a blank line, so it always carries a terminator.
  const end = lines[lines.length - 1] as Line;
  if (end.eol === '') lines[lines.length - 1] = { text: end.text, eol: nl };
  return reparse(lines);
}

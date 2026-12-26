/**
 * Line-based concrete syntax tree. The document is held as `lines` (see lines.ts) and every
 * structural element is a span of 0-based line indices into that array. Spans never own
 * text, so serialization is `joinLines(lines)` and mutations only touch the lines they edit.
 *
 * Block layout (the blocks tile the document in order, with no gaps or overlaps):
 *
 *     frontmatter?   "---" ... "---"
 *     preamble       lines before the first `##` heading or task heading (may be empty)
 *     (section | task)*
 *       section      a `##` heading and the non-task lines after it
 *       task         a `### <ID> <title>` heading up to the next `##`/task heading or EOF:
 *                    heading, field block, body (with optional Acceptance and Log lists)
 *
 * Only ATX headings outside fenced code blocks are significant. A level-3 heading without
 * an ID, and level 1 and 4-6 headings, are not boundaries: they stay inside the current block.
 */

import { detectNewline, isBlank, type Line, type LineEnding, type LineRange } from './lines.js';

/** A fenced code block. Lines from `open` to `close` (inclusive) are opaque. */
export interface FenceSpan {
  /** Line of the opening fence. */
  readonly open: number;
  /** Line of the closing fence, or `undefined` when the fence runs to end of document. */
  readonly close: number | undefined;
  readonly marker: '`' | '~';
  readonly length: number;
}

/** An ATX heading line outside fences and frontmatter. */
export interface HeadingLine {
  readonly line: number;
  readonly level: number;
  /** Heading content with markers, closing sequence and surrounding whitespace removed. */
  readonly text: string;
}

/** The frontmatter block, both fence lines included. */
export interface FrontmatterSpan {
  readonly range: LineRange;
  /** The YAML lines between the fences. */
  readonly content: LineRange;
}

/** A level-2 heading and the lines after it up to the next `##` or task heading. */
export interface SectionSpan {
  readonly range: LineRange;
  readonly heading: number;
  readonly title: string;
}

/**
 * A line in a task's field block. Purely lexical: `key` is the text before the first colon
 * and `value` the text after it, both trimmed. Lines without a colon have both `null`.
 * Key validity and value semantics are the parser's and validator's business.
 */
export interface FieldLineSpan {
  readonly line: number;
  readonly key: string | null;
  readonly value: string | null;
  /** 1-based column where the value starts (or where it would, for an empty value). */
  readonly valueColumn: number | null;
}

/** A list item: its first line (`- ...`) plus indented continuation lines. */
export type ListItemSpan = LineRange;

/** An `Acceptance:` or `Log:` list: marker line, then items until a non-item line. */
export interface ListSectionSpan {
  /** Marker line through the last item line. */
  readonly range: LineRange;
  readonly marker: number;
  readonly items: readonly ListItemSpan[];
}

export interface TaskSpan {
  /** Heading through the line before the next boundary (trailing blank lines included). */
  readonly range: LineRange;
  readonly heading: number;
  readonly id: string;
  readonly title: string;
  /** Lines directly after the heading up to the first blank, fence or heading line. */
  readonly fieldBlock: LineRange;
  readonly fields: readonly FieldLineSpan[];
  /** Everything after the field block, to the end of the task. */
  readonly body: LineRange;
  /** The first `Acceptance:` list in the body, if any. */
  readonly acceptance: ListSectionSpan | undefined;
  /** The first `Log:` list in the body, if any. */
  readonly log: ListSectionSpan | undefined;
}

export interface Cst {
  readonly lines: readonly Line[];
  /** Terminator to use for inserted lines: the document's first terminator, else LF. */
  readonly newline: Exclude<LineEnding, ''>;
  readonly frontmatter: FrontmatterSpan | undefined;
  readonly preamble: LineRange;
  readonly sections: readonly SectionSpan[];
  readonly tasks: readonly TaskSpan[];
  /** Every significant ATX heading in document order (including non-boundary ones). */
  readonly headings: readonly HeadingLine[];
  readonly fences: readonly FenceSpan[];
}

const FRONTMATTER_OPEN = /^\uFEFF?---[ \t]*$/;
const FRONTMATTER_CLOSE = /^---[ \t]*$/;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const ATX_HEADING = /^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$/;
const TASK_HEADING = /^([A-Za-z][A-Za-z0-9]*-[0-9]+)(?:[ \t](.*))?$/;
const ACCEPTANCE_MARKER = /^Acceptance:[ \t]*$/;
const LOG_MARKER = /^Log:[ \t]*$/;
const LIST_ITEM = /^ {0,3}[-*+](?:[ \t]|$)/;
const CONTINUATION = /^[ \t]+\S/;

const isBlankChar = (ch: string | undefined): boolean => ch === ' ' || ch === '\t';

/**
 * Drop an ATX closing sequence: trailing `#`s that follow a blank or start the content.
 * Scans from the end because an unanchored regex backtracks quadratically on long blank runs.
 */
function stripClosingHashes(content: string): string {
  let end = content.length;
  while (isBlankChar(content[end - 1])) end--;
  let start = end;
  while (content[start - 1] === '#') start--;
  const closes = start < end && (start === 0 || isBlankChar(content[start - 1]));
  return closes ? content.slice(0, start) : content;
}

/** Parse an ATX heading line (CommonMark rules, no container blocks). */
export function matchHeading(text: string): { level: number; text: string } | undefined {
  const m = ATX_HEADING.exec(text);
  if (!m) return undefined;
  const content = stripClosingHashes(m[2] as string).trim();
  return { level: (m[1] as string).length, text: content };
}

/** Split heading content into a task ID and title, if it starts with an ID. */
export function matchTaskHeading(content: string): { id: string; title: string } | undefined {
  const m = TASK_HEADING.exec(content);
  return m ? { id: m[1] as string, title: (m[2] ?? '').trim() } : undefined;
}

/**
 * Locate frontmatter: line 1 is `---` (a UTF-8 BOM is tolerated) and a later line is `---`.
 * Returns `'unclosed'` when the opening fence has no closing fence.
 */
export function findFrontmatter(lines: readonly Line[]): FrontmatterSpan | 'unclosed' | undefined {
  const first = lines[0];
  if (!first || !FRONTMATTER_OPEN.test(first.text)) return undefined;
  for (let i = 1; i < lines.length; i++) {
    if (FRONTMATTER_CLOSE.test((lines[i] as Line).text)) {
      return { range: { start: 0, end: i + 1 }, content: { start: 1, end: i } };
    }
  }
  return 'unclosed';
}

/** Find fenced code blocks from `start`; returns the spans and a per-line "opaque" mask. */
export function scanFences(
  lines: readonly Line[],
  start: number,
): { fences: FenceSpan[]; opaque: Uint8Array } {
  const fences: FenceSpan[] = [];
  const opaque = new Uint8Array(lines.length);
  let open: { line: number; marker: '`' | '~'; length: number } | undefined;
  for (let i = start; i < lines.length; i++) {
    const text = (lines[i] as Line).text;
    if (open) {
      opaque[i] = 1;
      const close = FENCE_CLOSE.exec(text);
      const run = close?.[1];
      if (run && run[0] === open.marker && run.length >= open.length) {
        fences.push({ open: open.line, close: i, marker: open.marker, length: open.length });
        open = undefined;
      }
      continue;
    }
    const m = FENCE_OPEN.exec(text);
    const run = m?.[1];
    if (!run) continue;
    const marker = run[0] as '`' | '~';
    // A backtick fence's info string may not contain backticks (CommonMark).
    if (marker === '`' && (m[2] as string).includes('`')) continue;
    open = { line: i, marker, length: run.length };
    opaque[i] = 1;
  }
  if (open)
    fences.push({ open: open.line, close: undefined, marker: open.marker, length: open.length });
  return { fences, opaque };
}

function fieldLine(line: number, text: string): FieldLineSpan {
  const colon = text.indexOf(':');
  if (colon < 0) return { line, key: null, value: null, valueColumn: null };
  const after = text.slice(colon + 1);
  const lead = after.length - after.trimStart().length;
  return {
    line,
    key: text.slice(0, colon).trim(),
    value: after.trim(),
    valueColumn: colon + 1 + lead + 1,
  };
}

function listSection(
  lines: readonly Line[],
  opaque: Uint8Array,
  marker: number,
  end: number,
): ListSectionSpan {
  const items: { start: number; end: number }[] = [];
  let i = marker + 1;
  for (; i < end; i++) {
    const text = (lines[i] as Line).text;
    if (!opaque[i] && LIST_ITEM.test(text)) items.push({ start: i, end: i + 1 });
    else if (items.length > 0 && !opaque[i] && CONTINUATION.test(text)) {
      (items[items.length - 1] as { end: number }).end = i + 1;
    } else break;
  }
  return { range: { start: marker, end: i }, marker, items };
}

function taskSpan(
  lines: readonly Line[],
  opaque: Uint8Array,
  isHeading: ReadonlySet<number>,
  heading: number,
  end: number,
  id: string,
  title: string,
): TaskSpan {
  const fields: FieldLineSpan[] = [];
  let i = heading + 1;
  for (; i < end; i++) {
    const text = (lines[i] as Line).text;
    if (isBlank(text) || opaque[i] || isHeading.has(i)) break;
    fields.push(fieldLine(i, text));
  }
  const body = { start: i, end };
  let acceptance: ListSectionSpan | undefined;
  let log: ListSectionSpan | undefined;
  for (let j = body.start; j < end; j++) {
    if (opaque[j]) continue;
    const text = (lines[j] as Line).text;
    if (!acceptance && ACCEPTANCE_MARKER.test(text)) {
      acceptance = listSection(lines, opaque, j, end);
      j = acceptance.range.end - 1;
    } else if (!log && LOG_MARKER.test(text)) {
      log = listSection(lines, opaque, j, end);
      j = log.range.end - 1;
    }
  }
  return {
    range: { start: heading, end },
    heading,
    id,
    title,
    fieldBlock: { start: heading + 1, end: body.start },
    fields,
    body,
    acceptance,
    log,
  };
}

export interface TokenizeOptions {
  /**
   * When false, everything after the frontmatter is a single opaque preamble with no
   * sections or tasks (used when BD001/BD002 make the document unusable as a board).
   */
  readonly structure?: boolean;
}

/** Build the CST for `lines`, given the already-located frontmatter span (if any). */
export function tokenize(
  lines: readonly Line[],
  frontmatter: FrontmatterSpan | undefined,
  { structure = true }: TokenizeOptions = {},
): Cst {
  const bodyStart = frontmatter ? frontmatter.range.end : 0;
  const { fences, opaque } = scanFences(lines, bodyStart);
  const headings: HeadingLine[] = [];
  for (let i = bodyStart; i < lines.length; i++) {
    if (opaque[i]) continue;
    const h = matchHeading((lines[i] as Line).text);
    if (h) headings.push({ line: i, level: h.level, text: h.text });
  }

  const boundaries: { line: number; task?: { id: string; title: string }; title: string }[] = [];
  if (structure) {
    for (const h of headings) {
      if (h.level === 2) boundaries.push({ line: h.line, title: h.text });
      else if (h.level === 3) {
        const task = matchTaskHeading(h.text);
        if (task) boundaries.push({ line: h.line, task, title: task.title });
      }
    }
  }

  const isHeading = new Set(headings.map((h) => h.line));
  const sections: SectionSpan[] = [];
  const tasks: TaskSpan[] = [];
  boundaries.forEach((b, k) => {
    const end = boundaries[k + 1]?.line ?? lines.length;
    if (b.task) tasks.push(taskSpan(lines, opaque, isHeading, b.line, end, b.task.id, b.title));
    else sections.push({ range: { start: b.line, end }, heading: b.line, title: b.title });
  });

  return {
    lines,
    newline: detectNewline(lines),
    frontmatter,
    preamble: { start: bodyStart, end: boundaries[0]?.line ?? lines.length },
    sections,
    tasks,
    headings,
    fences,
  };
}

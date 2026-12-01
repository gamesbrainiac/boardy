/**
 * Semantic validation. Parsing never throws and reports structural problems as it goes
 * (`board.diagnostics`); `validate` adds the checks that need the whole model: agent ids,
 * task statuses and field values. Every task is checked independently, so one bad task
 * never hides another.
 */

import type { Board } from './board.js';
import { isTokenCount } from './columns.js';
import { checkDependencies } from './deps.js';
import { createDiagnostic, type Diagnostic, type Position } from './diagnostics.js';
import type { Line } from './lines.js';
import type { Task } from './tasks.js';

const AGENT_ID = /^[a-z0-9][a-z0-9_-]*$/;
const FIELD_KEY = /^[a-z][a-z0-9_-]*$/;
const PRIORITIES: readonly string[] = ['low', 'medium', 'high', 'urgent'];
const TIMESTAMP_KEYS = ['lease', 'created', 'updated'] as const;
const TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/;
const KNOWN_FIELD_KEYS = [
  'status',
  'agent',
  'lease',
  'depends',
  'group',
  'priority',
  'tags',
  'created',
  'updated',
];

/** True for a real calendar instant written as an ISO-8601 UTC timestamp. */
export function isIsoTimestamp(value: string): boolean {
  const m = TIMESTAMP.exec(value);
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    hour < 24 &&
    minute < 60 &&
    second < 60
  );
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        (prev[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (prev[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return prev[b.length] as number;
}

/** The known field key a malformed key was probably meant to be, if any. */
function suggestKey(key: string): string | undefined {
  const lower = key.trim().toLowerCase();
  return KNOWN_FIELD_KEYS.find((k) => k === lower || distance(k, lower) === 1);
}

function checkAgentIds(board: Board): Diagnostic[] {
  const fm = board.frontmatter;
  if (!fm) return [];
  const out: Diagnostic[] = [];
  const toPosition = offsetMapper(board.cst.lines, fm.span.content.start, fm.span.content.end);
  const agents = fm.document.get('agents', true) as unknown as {
    items?: { key?: { value?: unknown; range?: [number, number, number] } }[];
  } | null;
  for (const pair of agents?.items ?? []) {
    const id = String(pair.key?.value);
    if (AGENT_ID.test(id)) continue;
    const at = pair.key?.range ? toPosition(pair.key.range[0]) : { line: 1, column: 1 };
    out.push(createDiagnostic('BD013', at, { found: JSON.stringify(id) }));
  }
  return out;
}

function checkTokenCounts(board: Board): Diagnostic[] {
  const fm = board.frontmatter;
  if (!fm) return [];
  const out: Diagnostic[] = [];
  const toPosition = offsetMapper(board.cst.lines, fm.span.content.start, fm.span.content.end);
  const agents = fm.document.get('agents', true) as unknown as {
    items?: {
      key?: { value?: unknown; range?: [number, number, number] };
      value?: { get?: (k: string, keepScalar?: boolean) => unknown } | null;
    }[];
  } | null;
  for (const pair of agents?.items ?? []) {
    if (typeof pair.value?.get !== 'function' || !pair.key?.range) continue;
    const node = pair.value.get('tokens', true) as { value?: unknown } | undefined;
    if (node === undefined || isTokenCount(node.value)) continue;
    out.push(
      createDiagnostic('BD044', toPosition(pair.key.range[0]), {
        id: String(pair.key.value),
        found: JSON.stringify(node.value) ?? 'null',
      }),
    );
  }
  return out;
}

function offsetMapper(lines: readonly Line[], start: number, end: number) {
  const starts: number[] = [];
  let offset = 0;
  for (let i = start; i < end; i++) {
    starts.push(offset);
    const line = lines[i] as Line;
    offset += line.text.length + line.eol.length;
  }
  return (at: number): Position => {
    let idx = starts.length - 1;
    while (idx > 0 && (starts[idx] as number) > at) idx--;
    return { line: start + Math.max(idx, 0) + 1, column: at - (starts[Math.max(idx, 0)] ?? 0) + 1 };
  };
}

function checkTask(task: Task, board: Board, lines: readonly Line[]): Diagnostic[] {
  const out: Diagnostic[] = [];
  const seen = new Set<string>();
  for (const f of task.span.fields) {
    const text = (lines[f.line] as Line).text;
    const at = (column: number | null): Position => ({ line: f.line + 1, column: column ?? 1 });
    if (f.key === null || !FIELD_KEY.test(f.key)) {
      const guess = f.key === null ? undefined : suggestKey(f.key);
      const hint = guess ? ` (did you mean \`${guess}\`?)` : '';
      out.push(createDiagnostic('BD042', at(1), { text: text.trim(), hint }));
      continue;
    }
    if (seen.has(f.key)) continue;
    seen.add(f.key);
    const value = f.value ?? '';
    if (value === '') continue;
    if (f.key === 'status' && !board.columns.some((c) => c.id === value)) {
      const valid = board.columns.map((c) => c.id).join(', ');
      out.push(createDiagnostic('BD021', at(f.valueColumn), { id: task.id, found: value, valid }));
    } else if (f.key === 'priority' && !PRIORITIES.includes(value)) {
      out.push(createDiagnostic('BD041', at(f.valueColumn), { found: value }));
    } else if ((TIMESTAMP_KEYS as readonly string[]).includes(f.key) && !isIsoTimestamp(value)) {
      out.push(createDiagnostic('BD040', at(f.valueColumn), { key: f.key, found: value }));
    }
  }
  return out;
}

function fieldAt(task: Task, key: string): Position {
  const f = task.span.fields.find((x) => x.key === key);
  return f
    ? { line: f.line + 1, column: f.valueColumn ?? 1 }
    : { line: task.span.heading + 1, column: 1 };
}

/** BD110-BD114: consistency warnings that need the whole model. */
function checkConsistency(board: Board): Diagnostic[] {
  const out: Diagnostic[] = [];
  const kindOf = new Map(board.columns.map((c) => [c.id, c.kind]));
  const firstById = new Map<string, Task>();
  for (const t of board.tasks) if (!firstById.has(t.id)) firstById.set(t.id, t);

  for (const task of board.tasks) {
    const heading = { line: task.span.heading + 1, column: 1 };
    const kind = task.status === undefined ? undefined : kindOf.get(task.status);
    if (task.agent !== undefined && board.agents.size > 0 && !board.agents.has(task.agent)) {
      out.push(
        createDiagnostic('BD110', fieldAt(task, 'agent'), {
          id: task.id,
          found: task.agent,
        }),
      );
    }
    if (kind === 'active' && task.agent === undefined) {
      out.push(createDiagnostic('BD112', heading, { id: task.id }));
    }
    if (task.lease !== undefined && task.agent === undefined) {
      out.push(createDiagnostic('BD113', fieldAt(task, 'lease'), { id: task.id }));
    }
    for (const dep of task.depends) {
      const target = firstById.get(dep);
      if (target && target.status !== undefined && kindOf.get(target.status) === 'cancelled') {
        out.push(createDiagnostic('BD114', fieldAt(task, 'depends'), { id: task.id, found: dep }));
      }
    }
  }

  const fm = board.frontmatter;
  const list = fm?.document.get('columns', true) as unknown as {
    items?: { range?: [number, number, number] | null; get?: (k: string) => unknown }[];
  } | null;
  if (fm && list?.items) {
    const toPosition = offsetMapper(board.cst.lines, fm.span.content.start, fm.span.content.end);
    for (const item of list.items) {
      const id = item.get?.('id');
      const column = board.columns.find((c) => c.id === id);
      if (!column?.wip || !item.range) continue;
      const count = board.tasks.filter((t) => t.status === column.id).length;
      if (count > column.wip) {
        out.push(
          createDiagnostic('BD111', toPosition(item.range[0]), {
            id: column.id,
            count: String(count),
            wip: String(column.wip),
          }),
        );
      }
    }
  }
  return out;
}

/**
 * Validate a board: its parse diagnostics plus the semantic checks, ordered by position.
 * `now` is accepted for time-dependent checks added by later tasks.
 */
export function validate(board: Board, _opts: { now?: Date } = {}): Diagnostic[] {
  const out = [
    ...board.diagnostics,
    ...checkAgentIds(board),
    ...checkTokenCounts(board),
    ...checkDependencies(board.tasks),
    ...checkConsistency(board),
  ];
  for (const task of board.tasks) out.push(...checkTask(task, board, board.cst.lines));
  return out.sort((a, b) => a.line - b.line || a.column - b.column);
}

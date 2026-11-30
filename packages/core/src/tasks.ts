/**
 * Task semantics layered on the CST's task spans: the field block becomes typed properties
 * (recognised fields) plus `unknownFields` (preserved as written), and structural problems
 * (BD020, BD102) are reported. Value validity (status, priority, timestamps) is the
 * validator's job, not this module's.
 */

import type { Cst, TaskSpan } from './cst.js';
import { createDiagnostic, type Diagnostic } from './diagnostics.js';
import type { Line } from './lines.js';
import {
  type AcceptanceItem,
  type AcceptanceProgress,
  acceptanceProgress,
  type LogEntry,
  readAcceptance,
  readLog,
} from './sections.js';

/** A field line this model does not recognise, kept with its source line (0-based). */
export interface UnknownField {
  readonly key: string;
  readonly value: string;
  readonly line: number;
}

/** A task. Acceptance and log semantics are layered on `span` by later parsers. */
export interface Task {
  readonly id: string;
  readonly title: string;
  readonly span: TaskSpan;
  /** Column id; `undefined` when absent (BD020). Not checked against columns here. */
  readonly status: string | undefined;
  readonly agent: string | undefined;
  /** Raw ISO-8601 text; parsing and validation happen later. */
  readonly lease: string | undefined;
  /** Comma-separated `depends` split and trimmed; empty when absent. */
  readonly depends: readonly string[];
  readonly group: string | undefined;
  readonly priority: string | undefined;
  readonly tags: readonly string[];
  readonly created: string | undefined;
  readonly updated: string | undefined;
  /** Fields with other keys, in source order (first occurrence of a recognised key wins). */
  readonly unknownFields: readonly UnknownField[];
  /** Items of the first `Acceptance:` list (empty when absent). */
  readonly acceptance: readonly AcceptanceItem[];
  readonly acceptanceProgress: AcceptanceProgress;
  /** Well-formed entries of the first `Log:` list; malformed lines are BD103. */
  readonly log: readonly LogEntry[];
}

const SCALAR_KEYS = [
  'status',
  'agent',
  'lease',
  'group',
  'priority',
  'created',
  'updated',
] as const;

function splitList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

/** Build the semantic task for a CST task span. */
export function readTask(span: TaskSpan, lines: readonly Line[] = []): Task {
  const known = new Map<string, string>();
  const unknownFields: UnknownField[] = [];
  const recognised = new Set<string>([...SCALAR_KEYS, 'depends', 'tags']);
  for (const f of span.fields) {
    if (f.key === null || f.value === null || f.key === '') continue;
    if (recognised.has(f.key)) {
      if (!known.has(f.key)) known.set(f.key, f.value);
    } else {
      unknownFields.push({ key: f.key, value: f.value, line: f.line });
    }
  }
  const scalar = (key: string): string | undefined => known.get(key) || undefined;
  const acceptance = readAcceptance(lines, span.acceptance);
  return {
    id: span.id,
    title: span.title,
    span,
    status: scalar('status'),
    agent: scalar('agent'),
    lease: scalar('lease'),
    depends: splitList(known.get('depends')),
    group: scalar('group'),
    priority: scalar('priority'),
    tags: splitList(known.get('tags')),
    created: scalar('created'),
    updated: scalar('updated'),
    unknownFields,
    acceptance,
    acceptanceProgress: acceptanceProgress(acceptance),
    log: readLog(lines, span.log).entries,
  };
}

/** Tasks in document order plus the task-structure diagnostics (BD020, BD102). */
export function readTasks(cst: Cst): { tasks: Task[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const tasks = cst.tasks.map((span) => readTask(span, cst.lines));
  for (const span of cst.tasks) {
    diagnostics.push(...readLog(cst.lines, span.log).diagnostics);
  }
  for (const task of tasks) {
    if (task.status === undefined) {
      diagnostics.push(
        createDiagnostic('BD020', { line: task.span.heading + 1, column: 1 }, { id: task.id }),
      );
    }
  }
  const taskHeadings = new Set(cst.tasks.map((t) => t.heading));
  for (const h of cst.headings) {
    if (h.level === 3 && !taskHeadings.has(h.line)) {
      diagnostics.push(
        createDiagnostic('BD102', { line: h.line + 1, column: 1 }, { text: h.text }),
      );
    }
  }
  diagnostics.sort((a, b) => a.line - b.line);
  return { tasks, diagnostics };
}

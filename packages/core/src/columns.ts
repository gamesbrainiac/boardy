/**
 * Columns and the agent registry, read from the frontmatter YAML document. Columns map
 * custom ids onto fixed kinds; invalid entries are reported and left out of the model.
 */

import { type Document, isMap, isNode, isSeq, type Node } from 'yaml';
import { createDiagnostic, type Diagnostic, type Position } from './diagnostics.js';

export const COLUMN_KINDS = ['backlog', 'ready', 'active', 'review', 'done', 'cancelled'] as const;
export type ColumnKind = (typeof COLUMN_KINDS)[number];

export interface Column {
  /** Column id, `[a-z][a-z0-9-]*`; task `status` values refer to it. */
  readonly id: string;
  readonly kind: ColumnKind;
  readonly name?: string;
  /** Work-in-progress limit. */
  readonly wip?: number;
}

/** Columns used when the frontmatter has no `columns` key. */
export const DEFAULT_COLUMNS: readonly Column[] = Object.freeze(
  (
    [
      ['backlog', 'backlog'],
      ['ready', 'ready'],
      ['doing', 'active'],
      ['review', 'review'],
      ['done', 'done'],
      ['cancelled', 'cancelled'],
    ] as const
  ).map(([id, kind]): Column => Object.freeze({ id, kind })),
);

/** An entry of the `agents` registry. */
export interface AgentInfo {
  readonly model?: string;
  readonly role?: string;
  readonly name?: string;
  /** Tokens the agent has spent: a non-negative safe integer. */
  readonly tokens?: number;
}

const COLUMN_ID = /^[a-z][a-z0-9-]*$/;

type ToPosition = (at: number) => Position;

function startOf(node: unknown, fallback: Position, toPosition: ToPosition): Position {
  const range = isNode(node) ? (node as Node).range : undefined;
  return range ? toPosition(range[0]) : fallback;
}

/**
 * Read `columns`. Absent key: the defaults. Otherwise the valid entries in order, with
 * BD010 (kind), BD011 (id) and BD012 (duplicate id) reported at the entry's line.
 */
export function readColumns(
  document: Document.Parsed,
  data: Readonly<Record<string, unknown>>,
  toPosition: ToPosition,
  opening: Position,
): { columns: readonly Column[]; diagnostics: Diagnostic[] } {
  if (data.columns === undefined) return { columns: DEFAULT_COLUMNS, diagnostics: [] };
  const diagnostics: Diagnostic[] = [];
  const columns: Column[] = [];
  const list = document.get('columns', true);
  const items = isSeq(list) ? list.items : [];
  if (!isSeq(list)) {
    diagnostics.push(
      createDiagnostic('BD003', startOf(list, opening, toPosition), {
        detail: '`columns` must be a list',
      }),
    );
  }
  const seen = new Set<string>();
  for (const item of items) {
    const at = startOf(item, opening, toPosition);
    const raw = isMap(item) ? item.toJSON() : undefined;
    const entry = (raw ?? {}) as Record<string, unknown>;
    const { id, kind, name, wip } = entry;
    if (typeof id !== 'string' || !COLUMN_ID.test(id)) {
      diagnostics.push(createDiagnostic('BD011', at, { found: JSON.stringify(id) ?? 'none' }));
      continue;
    }
    if (seen.has(id)) {
      diagnostics.push(createDiagnostic('BD012', at, { id }));
      continue;
    }
    seen.add(id);
    if (typeof kind !== 'string' || !(COLUMN_KINDS as readonly string[]).includes(kind)) {
      diagnostics.push(
        createDiagnostic('BD010', at, { id, found: JSON.stringify(kind) ?? 'none' }),
      );
      continue;
    }
    columns.push({
      id,
      kind: kind as ColumnKind,
      ...(typeof name === 'string' ? { name } : {}),
      ...(typeof wip === 'number' && Number.isInteger(wip) && wip > 0 ? { wip } : {}),
    });
  }
  return { columns, diagnostics };
}

/** True for a non-negative integer no larger than Number.MAX_SAFE_INTEGER. */
export function isTokenCount(value: unknown): value is number {
  return (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0)
  );
}

/** Read the `agents` registry: id to `{ model?, role?, name?, tokens? }` (valid fields only). */
export function readAgents(
  data: Readonly<Record<string, unknown>>,
): ReadonlyMap<string, AgentInfo> {
  const agents = new Map<string, AgentInfo>();
  const raw = data.agents;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return agents;
  for (const [id, value] of Object.entries(raw)) {
    const v = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
    agents.set(id, {
      ...(typeof v.model === 'string' ? { model: v.model } : {}),
      ...(typeof v.role === 'string' ? { role: v.role } : {}),
      ...(typeof v.name === 'string' ? { name: v.name } : {}),
      ...(isTokenCount(v.tokens) ? { tokens: v.tokens } : {}),
    });
  }
  return agents;
}

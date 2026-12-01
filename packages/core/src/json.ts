/**
 * The canonical JSON model: a plain, JSON-serializable view of a {@link Board} for the
 * renderer and the editor plugins. It contains no CST and no YAML Document. All line numbers
 * are 1-based. Optional values are omitted rather than `null`. The shape is described by
 * `schema/board.schema.json`, which is the contract; keep the two in sync.
 */

import type { Board } from './board.js';
import { type DerivedState, derive } from './derive.js';
import type { Diagnostic } from './diagnostics.js';
import { DEFAULT_ID_PREFIX, DEFAULT_LEASE_MS } from './frontmatter.js';
import { validate } from './validate.js';

/** Current version of the JSON model shape (not the board format version). */
export const MODEL_VERSION = 1;

export interface BoardMetaModel {
  /** Declared major format version, when readable. */
  version?: number;
  title?: string;
  /** Default lease duration in milliseconds. */
  leaseMs: number;
  idPrefix: string;
  /** Frontmatter keys starting with `x-`, as written. */
  extensions: Record<string, unknown>;
}

export interface ColumnModel {
  id: string;
  kind: string;
  name?: string;
  wip?: number;
}

export interface AgentModel {
  id: string;
  model?: string;
  role?: string;
  name?: string;
  /** Tokens the agent has spent. */
  tokens?: number;
}

export interface TaskLinesModel {
  /** Line of the `### <ID> <title>` heading. */
  heading: number;
  /** First line of the task (same as `heading`). */
  start: number;
  /** Last line of the task, inclusive (trailing blank lines included). */
  end: number;
}

export interface TaskModel {
  id: string;
  title: string;
  fields: {
    status?: string;
    agent?: string;
    lease?: string;
    depends: string[];
    group?: string;
    priority?: string;
    tags: string[];
    created?: string;
    updated?: string;
  };
  /** Field lines with keys this format does not define, in source order. */
  unknownFields: { key: string; value: string; line: number }[];
  acceptance: {
    items: { text: string; checked: boolean; line: number }[];
    progress: { done: number; total: number };
  };
  log: { timestamp: string; agent: string; message: string; line: number }[];
  lines: TaskLinesModel;
}

export interface BoardModel {
  /** Version of this model shape. */
  modelVersion: typeof MODEL_VERSION;
  board: BoardMetaModel;
  columns: ColumnModel[];
  agents: AgentModel[];
  tasks: TaskModel[];
  diagnostics: Diagnostic[];
  /** Present only when `now` was given. */
  derived?: { now: string; states: Record<string, DerivedState> };
}

/** Drop `undefined` properties so optional values are omitted from the JSON. */
function defined<R>(obj: object): R {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as R;
}

/** Convert a board to the canonical JSON model. Derived states are included iff `now` is given. */
export function toJSON(board: Board, opts: { now?: Date } = {}): BoardModel {
  const { now } = opts;
  const fm = board.frontmatter;
  const extensions: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fm?.data ?? {})) {
    if (key.startsWith('x-')) extensions[key] = JSON.parse(JSON.stringify(value ?? null));
  }
  const model: BoardModel = {
    modelVersion: MODEL_VERSION,
    board: defined({
      version: board.version,
      title: board.title,
      leaseMs: fm?.leaseMs ?? DEFAULT_LEASE_MS,
      idPrefix: fm?.idPrefix ?? DEFAULT_ID_PREFIX,
      extensions,
    }),
    columns: board.columns.map((c) =>
      defined({ id: c.id, kind: c.kind, name: c.name, wip: c.wip }),
    ),
    agents: [...board.agents].map(([id, a]) =>
      defined({ id, model: a.model, role: a.role, name: a.name, tokens: a.tokens }),
    ),
    tasks: board.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      fields: defined({
        status: t.status,
        agent: t.agent,
        lease: t.lease,
        depends: [...t.depends],
        group: t.group,
        priority: t.priority,
        tags: [...t.tags],
        created: t.created,
        updated: t.updated,
      }),
      unknownFields: t.unknownFields.map((f) => ({ key: f.key, value: f.value, line: f.line + 1 })),
      acceptance: {
        items: t.acceptance.map((i) => ({ text: i.text, checked: i.checked, line: i.line + 1 })),
        progress: { ...t.acceptanceProgress },
      },
      log: t.log.map((e) => ({
        timestamp: e.timestamp,
        agent: e.agent,
        message: e.message,
        line: e.line + 1,
      })),
      lines: { heading: t.span.heading + 1, start: t.span.range.start + 1, end: t.span.range.end },
    })),
    diagnostics: validate(board, now ? { now } : {}),
  };
  if (now) {
    model.derived = { now: now.toISOString(), states: Object.fromEntries(derive(board, now)) };
  }
  return model;
}

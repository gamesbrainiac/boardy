/**
 * Frontmatter extraction: parse the YAML between the `---` fences with the `yaml` Document
 * API (which keeps comments, key order and source ranges) and check the format version.
 */

import { type Document, isMap, isNode, isScalar, parseDocument } from 'yaml';
import { type AgentInfo, type Column, readAgents, readColumns } from './columns.js';
import type { FrontmatterSpan } from './cst.js';
import { createDiagnostic, type Diagnostic, type Position } from './diagnostics.js';
import type { Line } from './lines.js';

/** The only supported major version of the format. */
export const FORMAT_VERSION = 1;

/** Parsed frontmatter. `document` is the live YAML Document for comment-preserving edits. */
export interface Frontmatter {
  readonly span: FrontmatterSpan;
  readonly document: Document.Parsed;
  /** Plain-JS view of the YAML mapping (`{}` when empty, unreadable or not a mapping). */
  readonly data: Readonly<Record<string, unknown>>;
  /** Default lease duration in milliseconds (`lease`, default 30m). */
  readonly leaseMs: number;
  /** Task id prefix (`id_prefix`, default `T`). */
  readonly idPrefix: string;
  /** Board columns (`columns`, defaulting to the spec's default columns). */
  readonly columns: readonly Column[];
  /** The `agents` registry. */
  readonly agents: ReadonlyMap<string, AgentInfo>;
}

export const DEFAULT_LEASE_MS = 30 * 60_000;
export const DEFAULT_ID_PREFIX = 'T';
/** Frontmatter keys defined by the format; any other key not starting with `x-` is unknown. */
export const KNOWN_KEYS: ReadonlySet<string> = new Set([
  'boardy',
  'title',
  'columns',
  'agents',
  'lease',
  'id_prefix',
]);

/** Parse a lease duration such as `30m` or `2h` into milliseconds; undefined when invalid. */
export function parseDuration(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^(\d+)([mh])$/.exec(value.trim());
  if (!match) return undefined;
  const amount = Number.parseInt(match[1] as string, 10);
  if (amount <= 0) return undefined;
  return amount * (match[2] === 'h' ? 3_600_000 : 60_000);
}

export interface FrontmatterResult {
  readonly frontmatter: Frontmatter;
  /** The declared major version, when it could be read. */
  readonly version: number | undefined;
  readonly diagnostics: Diagnostic[];
  /** True when the board must not be interpreted further (BD002). */
  readonly fatal: boolean;
}

/** Maps offsets in the YAML text back to 1-based document positions. */
function positionMapper(lines: readonly Line[], span: FrontmatterSpan) {
  const starts: number[] = [];
  let offset = 0;
  for (let i = span.content.start; i < span.content.end; i++) {
    starts.push(offset);
    const line = lines[i] as Line;
    offset += line.text.length + line.eol.length;
  }
  return (at: number): Position => {
    let idx = starts.length - 1;
    while (idx > 0 && (starts[idx] as number) > at) idx--;
    if (idx < 0) return { line: span.range.start + 1, column: 1 };
    const column =
      Math.min(
        at - (starts[idx] as number),
        (lines[span.content.start + idx] as Line).text.length,
      ) + 1;
    return { line: span.content.start + idx + 1, column };
  };
}

/** Major version of a `boardy:` value: `1`, `1.2`, `"1"` and `"1.2.3"` all mean 1. */
export function majorVersion(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.trunc(value);
  if (typeof value === 'string' && /^\d+(\.\d+){0,2}$/.test(value.trim())) {
    return Number.parseInt(value, 10);
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse the frontmatter YAML and check `boardy`. YAML errors yield BD003 and skip the
 * version check (the board stays partially usable); a missing or unsupported `boardy`
 * yields fatal BD002.
 */
export function readFrontmatter(lines: readonly Line[], span: FrontmatterSpan): FrontmatterResult {
  let source = '';
  for (let i = span.content.start; i < span.content.end; i++) {
    const line = lines[i] as Line;
    source += line.text + line.eol;
  }
  const toPosition = positionMapper(lines, span);
  const document = parseDocument(source, { prettyErrors: false, logLevel: 'error' });
  const opening: Position = { line: span.range.start + 1, column: 1 };
  const diagnostics: Diagnostic[] = document.errors.map((error) =>
    createDiagnostic('BD003', toPosition(error.pos[0]), { detail: error.message }),
  );

  let js: unknown = null;
  try {
    js = document.toJS();
  } catch (error) {
    diagnostics.push(createDiagnostic('BD003', opening, { detail: (error as Error).message }));
  }
  if (js !== null && !isRecord(js)) {
    diagnostics.push(createDiagnostic('BD003', opening, { detail: 'expected a YAML mapping' }));
  }
  const data = isRecord(js) ? js : {};
  const leaseMs = parseDuration(data.lease) ?? DEFAULT_LEASE_MS;
  const idPrefix =
    typeof data.id_prefix === 'string' && data.id_prefix !== ''
      ? data.id_prefix
      : DEFAULT_ID_PREFIX;
  const cols = readColumns(document, data, toPosition, opening);
  const frontmatter: Frontmatter = {
    span,
    document,
    data,
    leaseMs,
    idPrefix,
    columns: cols.columns,
    agents: readAgents(data),
  };
  if (diagnostics.length > 0) {
    const version = majorVersion(data.boardy);
    return { frontmatter, version, diagnostics, fatal: false };
  }

  if (!('boardy' in data)) {
    diagnostics.push(createDiagnostic('BD002', opening, { found: 'none (no `boardy` key)' }));
    return { frontmatter, version: undefined, diagnostics, fatal: true };
  }
  const version = majorVersion(data.boardy);
  if (version !== FORMAT_VERSION) {
    const contents = document.contents;
    const pair = isMap(contents)
      ? contents.items.find((p) => isScalar(p.key) && p.key.value === 'boardy')
      : undefined;
    const node = pair?.value ?? pair?.key;
    const range = isNode(node) ? node.range : undefined;
    const at = range ? toPosition(range[0]) : opening;
    diagnostics.push(
      createDiagnostic('BD002', at, { found: JSON.stringify(data.boardy) ?? 'null' }),
    );
    return { frontmatter, version, diagnostics, fatal: true };
  }
  diagnostics.push(...cols.diagnostics, ...checkFrontmatter(document, data, toPosition));
  return { frontmatter, version, diagnostics, fatal: false };
}

/** Semantic frontmatter checks: invalid `lease` (BD043) and unknown keys (BD101). */
function checkFrontmatter(
  document: Document.Parsed,
  data: Readonly<Record<string, unknown>>,
  toPosition: (at: number) => Position,
): Diagnostic[] {
  const out: Diagnostic[] = [];
  const contents = document.contents;
  if (!isMap(contents)) return out;
  for (const pair of contents.items) {
    if (!isScalar(pair.key)) continue;
    const key = String(pair.key.value);
    if (key === 'lease' && parseDuration(data.lease) === undefined) {
      const node = isNode(pair.value) ? pair.value : pair.key;
      const at = toPosition((node.range as [number, number, number])[0]);
      out.push(createDiagnostic('BD043', at, { found: JSON.stringify(data.lease) ?? 'null' }));
    } else if (!KNOWN_KEYS.has(key) && !key.startsWith('x-')) {
      const at = toPosition((pair.key.range as [number, number, number])[0]);
      out.push(createDiagnostic('BD101', at, { key }));
    }
  }
  return out;
}

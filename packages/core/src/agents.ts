/**
 * Agent registry mutations: add, update or remove an entry of the frontmatter `agents` map.
 *
 * Like the task mutations these are pure and minimal-diff, but they work on YAML: the edit
 * is located with the `yaml` Document's source ranges and applied to the board's lines, so
 * only lines belonging to the `agents` map change. The Document is never re-stringified,
 * which would reflow formatting and comments elsewhere in the frontmatter.
 *
 * - Block map (`agents:` then indented entries, with flow or block values): an update
 *   replaces the entry's line(s) with one line, an add appends one line after the last
 *   entry at the map's indent, a remove deletes the entry's line(s). Comment lines between
 *   or after entries are kept; a comment at the end of a replaced line goes with it.
 * - Single-line flow map (`agents: { a: {...} }`): that one line is rewritten, keeping the
 *   other entries' source text verbatim.
 * - No `agents` key (or an empty/null value): an `agents:` block is inserted before the
 *   closing `---` (or the entry under the existing key).
 *
 * New entries are written as `<id>: { model: …, role: …, name: …, tokens: … }` in that key order, with
 * the document's dominant line ending. After every edit the frontmatter is re-parsed and the
 * edit is rejected (`unsupported-yaml`) if it no longer parses to the expected registry.
 */

import {
  type Document,
  isAlias,
  isCollection,
  isMap,
  isNode,
  isPair,
  isScalar,
  type Pair,
  parseDocument,
  type YAMLMap,
} from 'yaml';
import { type Board, parse } from './board.js';
import { isTokenCount } from './columns.js';
import type { FrontmatterSpan } from './cst.js';
import { joinLines, type Line } from './lines.js';
import { dominantNewline, MutationError } from './mutate.js';

/** Fields of an agent entry. Values are trimmed; empty or undefined values are omitted. */
export interface AgentInput {
  readonly model?: string;
  readonly role?: string;
  readonly name?: string;
  /** Tokens spent. Omitted keeps the stored count; given replaces it. */
  readonly tokens?: number;
}

const AGENT_ID = /^[a-z0-9][a-z0-9_-]*$/;
const FIELDS = ['model', 'role', 'name'] as const;

function requireTokens(tokens: number): void {
  if (!isTokenCount(tokens)) {
    throw new MutationError(
      'invalid-token-count',
      `invalid token count ${String(tokens)}: must be a non-negative integer up to ${Number.MAX_SAFE_INTEGER}`,
    );
  }
}

function requireAgentId(id: string): void {
  if (!AGENT_ID.test(id)) {
    throw new MutationError(
      'invalid-agent-id',
      `invalid agent id "${id}": must match [a-z0-9][a-z0-9_-]*`,
    );
  }
}

function unsupported(detail: string): never {
  throw new MutationError('unsupported-yaml', `cannot edit the agents registry: ${detail}`);
}

/** The trimmed, non-empty fields in canonical order. */
function normalise(
  info: { readonly [K in (typeof FIELDS)[number]]?: string | undefined },
): [string, string][] {
  const out: [string, string][] = [];
  for (const key of FIELDS) {
    const raw = info[key];
    if (raw === undefined) continue;
    if (/[\r\n]/.test(raw)) {
      throw new MutationError('invalid-value', `agent ${key} must be a single line`);
    }
    const v = raw.trim();
    if (v !== '') out.push([key, v]);
  }
  return out;
}

/** A flow-context scalar that reads back as exactly `value`: plain when safe, else quoted. */
function flowScalar(value: string): string {
  const doc = parseDocument(`{ k: ${value} }`, { logLevel: 'silent' });
  if (doc.errors.length === 0) {
    const js = doc.toJS() as { k?: unknown } | null;
    if (js?.k === value) return value;
  }
  return JSON.stringify(value);
}

/** The id as a mapping key; quoted when YAML would read it as something else (`00`, `true`). */
function keyText(id: string): string {
  return flowScalar(id);
}

function flowValue(fields: readonly [string, string][]): string {
  if (fields.length === 0) return '{}';
  return `{ ${fields.map(([k, v]) => `${k}: ${k === 'tokens' ? v : flowScalar(v)}`).join(', ')} }`;
}

function hasAnchors(node: unknown): boolean {
  if (isAlias(node)) return true;
  if (isNode(node) && node.anchor) return true;
  if (isPair(node)) return hasAnchors(node.key) || hasAnchors(node.value);
  if (isCollection(node)) return node.items.some(hasAnchors);
  return false;
}

/** Maps offsets in the frontmatter source to absolute line indices and columns. */
class SourceMap {
  private readonly starts: number[] = [];
  constructor(
    private readonly lines: readonly Line[],
    private readonly span: FrontmatterSpan,
  ) {
    let offset = 0;
    for (let i = span.content.start; i < span.content.end; i++) {
      this.starts.push(offset);
      const line = lines[i] as Line;
      offset += line.text.length + line.eol.length;
    }
  }

  line(offset: number): number {
    let idx = this.starts.length - 1;
    while (idx > 0 && (this.starts[idx] as number) > offset) idx--;
    return this.span.content.start + Math.max(idx, 0);
  }

  column(offset: number): number {
    return offset - (this.starts[this.line(offset) - this.span.content.start] as number);
  }

  /** Leading whitespace of the line holding `offset`. */
  indent(offset: number): string {
    return (this.lines[this.line(offset)] as Line).text.slice(0, this.column(offset));
  }
}

interface Registry {
  readonly lines: Line[];
  readonly span: FrontmatterSpan;
  readonly map: SourceMap;
  readonly root: YAMLMap | null;
  readonly pair: Pair | undefined;
}

function registry(board: Board): Registry {
  const fm = board.frontmatter;
  if (!fm) unsupported('the board has no frontmatter');
  const document: Document.Parsed = fm.document;
  if (document.errors.length > 0) unsupported('the frontmatter is not valid YAML');
  const contents = document.contents;
  if (contents !== null && (!isMap(contents) || contents.flow)) {
    unsupported('the frontmatter is not a block mapping');
  }
  const root = contents as YAMLMap | null;
  const pair = root?.items.find((p) => isScalar(p.key) && p.key.value === 'agents');
  if (pair && hasAnchors(pair)) unsupported('anchors and aliases are not supported in agents');
  const lines = [...board.cst.lines];
  return { lines, span: fm.span, map: new SourceMap(lines, fm.span), root, pair };
}

/** First and last line of a block-map entry. */
function entryLines(map: SourceMap, pair: Pair): [number, number] {
  const key = pair.key as { range: [number, number, number] };
  const start = key.range[0];
  const end = isNode(pair.value) ? (pair.value.range as [number, number, number])[1] : key.range[1];
  return [map.line(start), Math.max(map.line(start), map.line(Math.max(start, end - 1)))];
}

function keyOf(pair: Pair): string {
  if (!isScalar(pair.key)) unsupported('agent ids must be plain keys');
  return String(pair.key.value);
}

/** Source text of one flow-map item, from its key to the end of its value. */
function itemSource(source: string, pair: Pair): string {
  const key = pair.key as { range: [number, number, number] };
  const end = isNode(pair.value) ? (pair.value.range as [number, number, number])[1] : key.range[1];
  return source.slice(key.range[0], end);
}

type Edit = { readonly kind: 'set'; readonly entry: string } | { readonly kind: 'remove' };

/** Apply `edit` for `id` to the registry's lines; returns false when nothing applies. */
function edit(reg: Registry, id: string, change: Edit, nl: Line['eol']): boolean {
  const { lines, span, map, root, pair } = reg;
  const value = pair?.value;

  if (!pair || value === null || (isScalar(value) && value.value === null)) {
    if (change.kind === 'remove') return false;
    if (!pair) {
      const first = root?.items[0]?.key;
      const indent = isNode(first) ? map.indent((first.range as [number, number, number])[0]) : '';
      lines.splice(
        span.content.end,
        0,
        { text: `${indent}agents:`, eol: nl },
        { text: `${indent}  ${keyText(id)}: ${change.entry}`, eol: nl },
      );
      return true;
    }
    const keyStart = (pair.key as { range: [number, number, number] }).range[0];
    const keyLine = map.line(keyStart);
    if (isScalar(value) && value.range && value.range[1] > value.range[0]) {
      // An explicit null (`agents: ~`): drop it, keeping any trailing comment.
      const [s, e] = value.range;
      if (map.line(s) !== keyLine || map.line(e - 1) !== keyLine) unsupported('null on own line');
      const line = lines[keyLine] as Line;
      const text = line.text.slice(0, map.column(s)).trimEnd() + line.text.slice(map.column(e));
      lines[keyLine] = { text, eol: line.eol };
    }
    const indent = `${map.indent(keyStart)}  `;
    lines.splice(keyLine + 1, 0, { text: `${indent}${keyText(id)}: ${change.entry}`, eol: nl });
    return true;
  }

  if (!isMap(value)) unsupported('agents is not a mapping');
  const found = value.items.find((p) => keyOf(p) === id);

  if (value.flow) {
    const [s, e] = value.range as [number, number, number];
    const at = map.line(s);
    if (map.line(e - 1) !== at) unsupported('a flow-style agents map must fit on one line');
    if (!found && change.kind === 'remove') return false;
    const source = joinLines(lines.slice(span.content.start, span.content.end));
    const items: string[] = [];
    for (const p of value.items) {
      if (p !== found) items.push(itemSource(source, p));
      else if (change.kind === 'set') items.push(`${keyText(id)}: ${change.entry}`);
    }
    if (!found && change.kind === 'set') items.push(`${keyText(id)}: ${change.entry}`);
    const line = lines[at] as Line;
    const body = items.length === 0 ? '{}' : `{ ${items.join(', ')} }`;
    const text = line.text.slice(0, map.column(s)) + body + line.text.slice(map.column(e));
    lines[at] = { text, eol: line.eol };
    return true;
  }

  if (found) {
    const [start, end] = entryLines(map, found);
    if (change.kind === 'remove') {
      lines.splice(start, end - start + 1);
    } else {
      const keyStart = (found.key as { range: [number, number, number] }).range[0];
      const text = `${map.indent(keyStart)}${keyText(id)}: ${change.entry}`;
      lines.splice(start, end - start + 1, { text, eol: (lines[end] as Line).eol });
    }
    return true;
  }
  if (change.kind === 'remove') return false;
  const last = value.items[value.items.length - 1] as Pair;
  const firstKey = (value.items[0] as Pair).key as { range: [number, number, number] };
  const [, end] = entryLines(map, last);
  lines.splice(end + 1, 0, {
    text: `${map.indent(firstKey.range[0])}${keyText(id)}: ${change.entry}`,
    eol: nl,
  });
  return true;
}

/** Re-parse the edited lines and check the registry reads back as intended. */
function commit(board: Board, reg: Registry, check: (next: Board) => boolean): Board {
  const text = joinLines(reg.lines);
  if (text === joinLines(board.cst.lines)) return board;
  const next = parse(text);
  if (!next.frontmatter || next.frontmatter.document.errors.length > 0 || !check(next)) {
    unsupported('the edit would not produce a valid registry');
  }
  return next;
}

/**
 * Add agent `id` to the registry, or update its entry, returning a new Board. Fields given
 * in `info` override the stored ones; omitted fields (model, role, name and tokens) are kept.
 * An empty string clears a text field. Only lines belonging
 * to the `agents` map change, plus an inserted `agents:` line when there was no registry.
 *
 * @throws {MutationError} `invalid-agent-id`, `invalid-value` (multi-line field), `invalid-token-count`, or
 * `unsupported-yaml` (no frontmatter, invalid YAML, anchors/aliases in `agents`, a
 * non-map or multi-line flow registry).
 */
export function setAgent(board: Board, id: string, info: AgentInput): Board {
  requireAgentId(id);
  const stored = board.agents.get(id);
  const fields = normalise({
    model: info.model ?? stored?.model,
    role: info.role ?? stored?.role,
    name: info.name ?? stored?.name,
  });
  const tokens = info.tokens ?? stored?.tokens;
  if (info.tokens !== undefined) requireTokens(info.tokens);
  const reg = registry(board);
  const want = JSON.stringify({
    ...Object.fromEntries(fields),
    ...(tokens === undefined ? {} : { tokens }),
  });
  if (tokens !== undefined) fields.push(['tokens', String(tokens)]);
  edit(reg, id, { kind: 'set', entry: flowValue(fields) }, dominantNewline(reg.lines));
  return commit(board, reg, (next) => {
    const got = next.agents.get(id);
    return got !== undefined && JSON.stringify(got) === want;
  });
}

/**
 * Remove agent `id` from the registry, returning a new Board (the input board when the id
 * is not registered). Only the entry's lines change; removing the last entry leaves an
 * empty `agents:` key. Task `agent` values are never touched.
 *
 * @throws {MutationError} `invalid-agent-id` or `unsupported-yaml`.
 */
export function removeAgent(board: Board, id: string): Board {
  requireAgentId(id);
  const reg = registry(board);
  if (!edit(reg, id, { kind: 'remove' }, dominantNewline(reg.lines))) return board;
  return commit(board, reg, (next) => !next.agents.has(id));
}

/**
 * Safe markdown subset for task bodies. Board content is written by agents and is untrusted.
 *
 * Supported: paragraphs, ATX headings, fenced code, flat ordered/unordered lists, emphasis,
 * strong, inline code, links and images. Everything else degrades to text.
 *
 * Safety model:
 * - Parsing produces a plain AST; rendering maps it to Lit templates only. Untrusted text is
 *   only ever a bound *value* (text node or quoted attribute value), never template markup.
 *   No innerHTML, unsafeHTML, or DOMParser anywhere.
 * - Raw HTML is never interpreted, so it shows as literal text.
 * - Links are emitted only for http, https and mailto URLs (see `safeHref`); any other link
 *   is rendered as its literal markdown source.
 * - Images never load: they become a placeholder showing the alt text, and the URL is dropped.
 */
import { html, nothing, type TemplateResult } from 'lit';

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'em' | 'strong'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] }
  | { type: 'image'; alt: string };

export type Block =
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'heading'; level: number; children: Inline[] }
  | { type: 'code'; lang: string; text: string }
  | { type: 'list'; ordered: boolean; start: number; items: Inline[][] };

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
/** Raw destinations must look like this before URL parsing; anything odd is rejected. */
const SAFE_RAW_URL = /^(?:https?:\/\/|mailto:)[^\s\\<>]*$/i;
/** True when `s` holds a C0 control character or DEL, which browsers silently strip from URLs. */
const hasControlChar = (s: string) =>
  [...s].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);

/**
 * The normalised href for an allowlisted URL, or `undefined`. Deliberately strict: no HTML
 * entity or percent decoding happens before the scheme check, and whitespace or control
 * characters anywhere (which browsers strip, e.g. `java\tscript:`) reject the URL outright.
 */
export function safeHref(raw: string): string | undefined {
  const trimmed = raw.replace(/^ +| +$/g, '');
  if (!SAFE_RAW_URL.test(trimmed) || hasControlChar(trimmed)) return undefined;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return undefined;
  }
  return ALLOWED_PROTOCOLS.has(url.protocol) ? url.href : undefined;
}

// ---------------------------------------------------------------------------------------------
// Inline parsing

const MAX_DEPTH = 8;
const ESCAPABLE = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);
const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

function pushText(out: Inline[], text: string): void {
  if (text === '') return;
  const last = out[out.length - 1];
  if (last?.type === 'text') last.text += text;
  else out.push({ type: 'text', text });
}

/** Index of the `]` matching the `[` at `open`, honouring escapes and code spans; or -1. */
function matchBracket(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '\\') i++;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Parses `(dest "title")` starting at `open` (which must be `(`). Returns the destination and
 * the index after `)`, or undefined. Parentheses in the destination must balance.
 */
function parseDestination(src: string, open: number): { dest: string; end: number } | undefined {
  if (src[open] !== '(') return undefined;
  let i = open + 1;
  while (src[i] === ' ') i++;
  const start = i;
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '\\') {
      i++;
    } else if (c === '(') {
      depth++;
    } else if (c === ')') {
      if (depth === 0) break;
      depth--;
    } else if (c === ' ') {
      break;
    }
  }
  const dest = src.slice(start, i);
  while (src[i] === ' ') i++;
  if (src[i] === '"' || src[i] === "'") {
    const quote = src[i];
    const close = src.indexOf(quote as string, i + 1);
    if (close === -1) return undefined;
    i = close + 1;
    while (src[i] === ' ') i++;
  }
  if (src[i] !== ')') return undefined;
  return { dest, end: i + 1 };
}

/** Finds a closing emphasis run `delim` after `from` that is not preceded by whitespace. */
function findCloser(src: string, delim: string, from: number): number {
  let i = from;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      i += 2;
      continue;
    }
    if (c === '`') {
      // Skip code spans: emphasis never closes inside one.
      let run = 1;
      while (src[i + run] === '`') run++;
      const fence = '`'.repeat(run);
      const close = src.indexOf(fence, i + run);
      if (close !== -1) {
        i = close + run;
        continue;
      }
    }
    if (
      src.startsWith(delim, i) &&
      !isSpace(src[i - 1]) &&
      // A single delimiter must not be half of a double one.
      (delim.length === 2 || src[i + 1] !== delim) &&
      (delim[0] !== '_' || !isWordChar(src[i + delim.length]))
    ) {
      return i;
    }
    i++;
  }
  return -1;
}

export function parseInline(src: string, depth = 0, allowLinks = true): Inline[] {
  const out: Inline[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] as string;

    if (c === '\\' && ESCAPABLE.test(src[i + 1] ?? '')) {
      pushText(out, src[i + 1] as string);
      i += 2;
      continue;
    }

    if (c === '`') {
      let run = 1;
      while (src[i + run] === '`') run++;
      const fence = '`'.repeat(run);
      const close = src.indexOf(fence, i + run);
      if (close !== -1 && src[close + run] !== '`') {
        out.push({ type: 'code', text: src.slice(i + run, close) });
        i = close + run;
      } else {
        pushText(out, fence);
        i += run;
      }
      continue;
    }

    const isImage = c === '!' && src[i + 1] === '[';
    if ((c === '[' && allowLinks) || isImage) {
      const open = isImage ? i + 1 : i;
      const close = matchBracket(src, open);
      const target = close === -1 ? undefined : parseDestination(src, close + 1);
      if (target !== undefined) {
        const label = src.slice(open + 1, close);
        if (isImage) {
          out.push({ type: 'image', alt: label });
        } else {
          const href = safeHref(target.dest);
          if (href !== undefined && depth < MAX_DEPTH) {
            out.push({ type: 'link', href, children: parseInline(label, depth + 1, false) });
          } else {
            pushText(out, src.slice(i, target.end));
          }
        }
        i = target.end;
        continue;
      }
      pushText(out, isImage ? '![' : '[');
      i = open + 1;
      continue;
    }

    if ((c === '*' || c === '_') && depth < MAX_DEPTH) {
      const double = src[i + 1] === c;
      const delim = double ? c + c : c;
      const after = src[i + delim.length];
      const canOpen = !isSpace(after) && (c !== '_' || !isWordChar(src[i - 1]));
      if (canOpen) {
        const close = findCloser(src, delim, i + delim.length);
        if (close !== -1) {
          out.push({
            type: double ? 'strong' : 'em',
            children: parseInline(src.slice(i + delim.length, close), depth + 1, allowLinks),
          });
          i = close + delim.length;
          continue;
        }
      }
      pushText(out, delim);
      i += delim.length;
      continue;
    }

    // Plain run up to the next special character.
    let j = i + 1;
    while (j < src.length && !/[\\`[!*_]/.test(src[j] as string)) j++;
    pushText(out, src.slice(i, j));
    i = j;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Block parsing

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*#*[ \t]*$/;
const LIST_ITEM = /^ {0,3}(?:([-*+])|(\d{1,9})[.)])[ \t]+(.*)$/;

export function parseMarkdown(src: string): Block[] {
  const lines = src.split(/\r?\n/);
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; start: number; items: string[] } | undefined;

  const flush = () => {
    if (para.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(para.join(' ')) });
      para = [];
    }
    if (list !== undefined) {
      blocks.push({
        type: 'list',
        ordered: list.ordered,
        start: list.start,
        items: list.items.map((item) => parseInline(item)),
      });
      list = undefined;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] as string;
    const trimmed = line.trim();

    const fence = FENCE.exec(line);
    if (fence) {
      flush();
      const marker = fence[1] as string;
      const body: string[] = [];
      let j = i + 1;
      for (; j < lines.length; j++) {
        const l = (lines[j] as string).trim();
        if (l.length >= marker.length && l === (marker[0] as string).repeat(l.length)) break;
        body.push(lines[j] as string);
      }
      blocks.push({ type: 'code', lang: fence[2] ?? '', text: body.join('\n') });
      i = j;
      continue;
    }

    if (trimmed === '') {
      flush();
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: 'heading',
        level: (heading[1] as string).length,
        children: parseInline(heading[2] ?? ''),
      });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = item[2] !== undefined;
      if (para.length > 0 || (list !== undefined && list.ordered !== ordered)) flush();
      list ??= { ordered, start: ordered ? Number(item[2]) : 1, items: [] };
      list.items.push((item[3] as string).trim());
      continue;
    }

    if (list !== undefined && /^\s/.test(line)) {
      const idx = list.items.length - 1;
      list.items[idx] = `${list.items[idx]} ${trimmed}`;
      continue;
    }

    if (list !== undefined) flush();
    para.push(trimmed);
  }
  flush();
  return blocks;
}

// ---------------------------------------------------------------------------------------------
// Rendering (Lit templates only)

function renderInline(nodes: Inline[]): unknown[] {
  return nodes.map((n): unknown => {
    switch (n.type) {
      case 'text':
        return n.text;
      case 'code':
        return html`<code>${n.text}</code>`;
      case 'em':
        return html`<em>${renderInline(n.children)}</em>`;
      case 'strong':
        return html`<strong>${renderInline(n.children)}</strong>`;
      case 'link':
        return html`<a href="${n.href}" target="_blank" rel="noopener noreferrer">${renderInline(n.children)}</a>`;
    }
    // Image: a placeholder with the alt text. The URL was dropped at parse time.
    const label = n.alt === '' ? 'Image' : `Image: ${n.alt}`;
    return html`<span class="img-placeholder" role="img" aria-label="${label}">[${label}]</span>`;
  });
}

function renderHeading(level: number, content: unknown[]): TemplateResult {
  // The drawer title is an h3, so body headings start at h4.
  if (level <= 1) return html`<h4>${content}</h4>`;
  if (level === 2) return html`<h5>${content}</h5>`;
  return html`<h6>${content}</h6>`;
}

function renderBlock(b: Block): TemplateResult {
  switch (b.type) {
    case 'paragraph':
      return html`<p>${renderInline(b.children)}</p>`;
    case 'heading':
      return renderHeading(b.level, renderInline(b.children));
    case 'code':
      return html`<pre><code>${b.text}</code></pre>`;
    case 'list': {
      const items = b.items.map((item) => html`<li>${renderInline(item)}</li>`);
      if (!b.ordered) return html`<ul>${items}</ul>`;
      return html`<ol start="${b.start === 1 ? nothing : b.start}">${items}</ol>`;
    }
  }
}

export function renderMarkdown(src: string): TemplateResult {
  return html`${parseMarkdown(src).map(renderBlock)}`;
}

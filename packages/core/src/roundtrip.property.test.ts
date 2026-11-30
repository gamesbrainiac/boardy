import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parse, serialize } from './index.js';
import type { LineRange } from './lines.js';

const word = fc.stringMatching(/^[A-Za-z0-9_.-]{1,12}$/);
const trailing = fc.constantFrom('', ' ', '  ', '\t', ' \t ');
const eol = fc.constantFrom('\n', '\r\n');

/** One board-like line (without terminator); several kinds the tokenizer treats specially. */
const boardLine: fc.Arbitrary<string> = fc.oneof(
  fc.constant(''),
  fc.tuple(word, trailing).map(([w, t]) => `${w}${t}`),
  fc
    .tuple(fc.integer({ min: 1, max: 30 }), word, trailing)
    .map(([n, w, t]) => `### T-${n} ${w}${t}`),
  fc.tuple(fc.integer({ min: 1, max: 6 }), word).map(([n, w]) => `${'#'.repeat(n)} ${w}`),
  fc
    .tuple(fc.constantFrom('status', 'agent', 'depends', 'Status', 'x-key'), word, trailing)
    .map(([k, v, t]) => `${k}: ${v}${t}`),
  fc.constantFrom('Acceptance:', 'Log:', 'Acceptance: ', '- [ ] todo', '- [x] done', '  more'),
  fc.tuple(word).map(([w]) => `- 2026-11-30T21:04:00Z backend-1: ${w}`),
  fc.constantFrom('```', '```ts', '~~~', '~~~~', '   ```', '    ```', '````', '---', '...'),
  fc.constantFrom('<!-- ### T-9 hidden -->', '<div>', '</div>', 'éè ☃', '\t'),
);

const frontmatter = fc.oneof(
  fc.constant<string[]>([]),
  fc.constant(['---', 'boardy: 1', 'title: Plan', '---']),
  fc.constant(['---', 'boardy: 2', '---']),
  fc.constant(['---', 'boardy: 1', 'title: [unclosed', '---']),
  fc.constant(['---', 'boardy: 1', '# comment  ', 'x-orchestrator: claude']),
);

/** A document: optional frontmatter, body lines, per-line LF/CRLF, optional final newline. */
const document = fc
  .tuple(frontmatter, fc.array(boardLine, { maxLength: 40 }), fc.boolean(), fc.boolean())
  .chain(([fm, body, finalNewline, bom]) => {
    const lines = [...fm, ...body];
    return fc.array(eol, { minLength: lines.length, maxLength: lines.length }).map((eols) => {
      const text = lines
        .map((line, i) => line + (i < lines.length - 1 || finalNewline ? eols[i] : ''))
        .join('');
      return bom ? `\uFEFF${text}` : text;
    });
  });

function covered(range: LineRange): number[] {
  return Array.from({ length: range.end - range.start }, (_, i) => range.start + i);
}

describe('round-trip property', () => {
  it('serialize(parse(text)) === text for generated board-like documents', () => {
    fc.assert(
      fc.property(document, (text) => {
        expect(serialize(parse(text))).toBe(text);
      }),
      { numRuns: 500 },
    );
  });

  it('serialize(parse(text)) === text for arbitrary strings', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 200 }), (text) => {
        expect(serialize(parse(text))).toBe(text);
      }),
      { numRuns: 500 },
    );
  });

  it('frontmatter, preamble, sections and tasks tile the document in order', () => {
    fc.assert(
      fc.property(document, (text) => {
        const { cst } = parse(text);
        const blocks = [
          ...(cst.frontmatter ? [cst.frontmatter.range] : []),
          cst.preamble,
          ...[...cst.sections.map((s) => s.range), ...cst.tasks.map((t) => t.range)].sort(
            (a, b) => a.start - b.start,
          ),
        ];
        const lines = blocks.flatMap(covered);
        expect(lines).toEqual(cst.lines.map((_, i) => i));
        for (const task of cst.tasks) {
          expect(task.fieldBlock.start).toBe(task.heading + 1);
          expect(task.fieldBlock.end).toBe(task.body.start);
          expect(task.body.end).toBe(task.range.end);
        }
      }),
      { numRuns: 300 },
    );
  });
});

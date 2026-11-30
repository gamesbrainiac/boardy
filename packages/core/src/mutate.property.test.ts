import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parse, removeField, serialize, setField } from './index.js';
import { joinLines, type Line, splitLines } from './lines.js';

const word = fc.stringMatching(/^[A-Za-z0-9_.-]{1,10}$/);
const trailing = fc.constantFrom('', '', ' ', '\t');
const KEYS = [
  'status',
  'agent',
  'lease',
  'depends',
  'group',
  'priority',
  'tags',
  'created',
  'updated',
  'x-key',
  'owner',
] as const;
const key = fc.constantFrom(...KEYS);

/** A field line in one of the spacing styles agents and humans actually write. */
const fieldLine = fc
  .tuple(key, fc.constantFrom(': ', ':', ':  ', ' : ', ':\t'), fc.option(word), trailing)
  .map(([k, sep, v, t]) => `${k}${sep}${v ?? ''}${t}`);

/** Body lines, including the kinds the tokenizer treats specially. */
const bodyLine = fc.oneof(
  fc.constant(''),
  fc.tuple(word, trailing).map(([w, t]) => `${w} text${t}`),
  fc.constantFrom('Acceptance:', '- [ ] todo', '- [x] done', 'Log:', '  more', '#### Notes'),
  fc.tuple(word).map(([w]) => `- 2026-11-30T21:04:00Z backend-1: ${w}`),
  fc.constantFrom('```', '```ts', '~~~', 'status: in-a-fence', '<div>', 'éè ☃'),
);

/** Lines directly under a heading: fields, nothing, or description text glued to the heading. */
const fieldBlock = fc.oneof(
  { weight: 4, arbitrary: fc.array(fieldLine, { minLength: 1, maxLength: 6 }) },
  { weight: 1, arbitrary: fc.constant<string[]>([]) },
  {
    weight: 1,
    arbitrary: fc.array(
      word.map((w) => `Description ${w}`),
      { maxLength: 2 },
    ),
  },
);

const task = fc.tuple(word, fieldBlock, fc.array(bodyLine, { maxLength: 6 }));

/** Close a dangling fence so later headings stay significant (fences here are all 3 long). */
function balanced(lines: string[]): string[] {
  let open: string | undefined;
  for (const l of lines) {
    const m = /^(```|~~~)/.exec(l)?.[1];
    if (m && (!open || (m === open && l === m))) open = open ? undefined : m;
  }
  return open ? [...lines, open] : lines;
}

/** A corpus-like board: frontmatter, preamble, tasks T-1..T-n, mixed EOLs, optional final EOL. */
const board = fc
  .tuple(
    fc.array(bodyLine, { maxLength: 3 }),
    fc.array(task, { minLength: 1, maxLength: 6 }),
    fc.constantFrom<Line['eol'][]>(['\n'], ['\r\n'], ['\n', '\r\n'], ['\r\n', '\r\n', '\n']),
    fc.boolean(),
  )
  .chain(([preamble, tasks, eolPool, finalNewline]) => {
    const lines = ['---', 'boardy: 1', 'title: Plan', '---', ...balanced(preamble)];
    tasks.forEach(([title, fields, body], i) => {
      lines.push(`### T-${i + 1} ${title}`, ...fields, ...balanced(body));
    });
    return fc
      .array(fc.constantFrom(...eolPool), { minLength: lines.length, maxLength: lines.length })
      .map((eols) =>
        joinLines(
          lines.map((text, i) => ({
            text,
            eol: i < lines.length - 1 || finalNewline ? (eols[i] as Line['eol']) : '',
          })),
        ),
      );
  });

/** The lines that differ between `a` and `b` after removing their common prefix and suffix. */
function diff(a: string, b: string): { removed: Line[]; added: Line[] } {
  const x = splitLines(a);
  const y = splitLines(b);
  const same = (p: Line | undefined, q: Line | undefined) =>
    p !== undefined && q !== undefined && p.text === q.text && p.eol === q.eol;
  let head = 0;
  while (head < x.length && head < y.length && same(x[head], y[head])) head++;
  let tail = 0;
  while (
    tail < x.length - head &&
    tail < y.length - head &&
    same(x[x.length - 1 - tail], y[y.length - 1 - tail])
  )
    tail++;
  return { removed: x.slice(head, x.length - tail), added: y.slice(head, y.length - tail) };
}

/**
 * Exactly one changed line, or one of the two documented insert edge cases (see mutate.ts):
 * a blank separator after a field inserted above description text glued to the heading, or
 * the document's last line gaining a terminator when the new line is appended after it.
 */
function assertOneLine(before: string, after: string): void {
  const { removed, added } = diff(before, after);
  if (added.length === 1 && removed.length <= 1) return;
  if (removed.length === 0 && added.length === 2) {
    expect(added[1]?.text).toBe('');
    return;
  }
  expect(removed.length).toBe(1);
  expect(added.length).toBe(2);
  expect(removed[0]?.eol).toBe('');
  expect(added[0]?.text).toBe(removed[0]?.text);
}

describe('minimal-diff mutation property', () => {
  it('a random setField changes exactly one line and round-trips', () => {
    fc.assert(
      fc.property(board, fc.nat(), key, word, (text, pick, k, value) => {
        const input = parse(text);
        const target = input.tasks[pick % input.tasks.length];
        if (!target) throw new Error('generated board has no tasks');
        const current = target.span.fields.find((f) => f.key === k);
        fc.pre(current?.value !== value);

        const out = serialize(setField(input, target.id, k, value));
        expect(serialize(input)).toBe(text);
        expect(serialize(parse(out))).toBe(out);
        assertOneLine(text, out);
        const reparsed = parse(out).tasks.find((t) => t.id === target.id);
        expect(reparsed?.span.fields.find((f) => f.key === k)?.value).toBe(value);
      }),
      { numRuns: 500 },
    );
  });

  it('a random removeField deletes exactly one line and round-trips', () => {
    fc.assert(
      fc.property(board, fc.nat(), fc.nat(), (text, pick, which) => {
        const input = parse(text);
        const target = input.tasks[pick % input.tasks.length];
        if (!target) throw new Error('generated board has no tasks');
        const keys = target.span.fields.flatMap((f) =>
          f.key && /^[a-z][a-z0-9_-]*$/.test(f.key) ? [f.key] : [],
        );
        fc.pre(keys.length > 0);
        const k = keys[which % keys.length] as string;

        const out = serialize(removeField(input, target.id, k));
        expect(serialize(input)).toBe(text);
        expect(serialize(parse(out))).toBe(out);
        const { removed, added } = diff(text, out);
        expect(added).toEqual([]);
        expect(removed.length).toBe(1);
        expect(splitLines(out).length).toBe(splitLines(text).length - 1);
      }),
      { numRuns: 500 },
    );
  });
});

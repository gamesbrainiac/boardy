import { describe, expect, it } from 'vitest';
import { findFrontmatter, matchHeading, matchTaskHeading, scanFences, tokenize } from './cst.js';
import { type Line, splitLines } from './lines.js';

const doc = (...lines: string[]) => splitLines(`${lines.join('\n')}\n`);
const cstOf = (lines: Line[]) => {
  const fm = findFrontmatter(lines);
  return tokenize(lines, typeof fm === 'object' ? fm : undefined);
};
const texts = (lines: readonly Line[], range: { start: number; end: number }) =>
  lines.slice(range.start, range.end).map((l) => l.text);

describe('matchHeading', () => {
  it.each([
    ['### T-1 Title', 3, 'T-1 Title'],
    ['   ## Indented', 2, 'Indented'],
    ['###', 3, ''],
    ['### Closed ###  ', 3, 'Closed'],
    ['### ###', 3, ''],
    ['### foo#', 3, 'foo#'],
    ['#\tTab', 1, 'Tab'],
  ])('%j is level %i with text %j', (line, level, text) => {
    expect(matchHeading(line)).toEqual({ level, text });
  });

  it.each(['    ### code', '###nospace', '####### seven', 'plain'])(
    '%j is not a heading',
    (line) => {
      expect(matchHeading(line)).toBeUndefined();
    },
  );
});

describe('matchTaskHeading', () => {
  it('splits ID and title', () => {
    expect(matchTaskHeading('T-003 Implement JWT refresh')).toEqual({
      id: 'T-003',
      title: 'Implement JWT refresh',
    });
    expect(matchTaskHeading('AUTH2-7')).toEqual({ id: 'AUTH2-7', title: '' });
  });

  it.each(['Notes', '1-2 x', 'T-x title', 'T-1: colon', 'T_1 x'])('rejects %j', (text) => {
    expect(matchTaskHeading(text)).toBeUndefined();
  });
});

describe('headings with long runs of whitespace', () => {
  const run = '\t'.repeat(100_000);
  // Linear matching takes a few milliseconds; backtracking took over 20 seconds.
  const timed = (fn: () => unknown) => {
    const started = performance.now();
    const result = fn();
    expect(performance.now() - started).toBeLessThan(1000);
    return result;
  };

  it('matches the heading in linear time', { timeout: 120_000 }, () => {
    expect(timed(() => matchHeading(`# a${run}b`))).toEqual({ level: 1, text: `a${run}b` });
    expect(timed(() => matchHeading(`# a${run}##${run}`))).toEqual({ level: 1, text: 'a' });
  });

  it('matches the task id in linear time', { timeout: 120_000 }, () => {
    expect(timed(() => matchTaskHeading(`T-1${run}b`))).toEqual({ id: 'T-1', title: 'b' });
    expect(timed(() => matchTaskHeading(`T-1${run}\u2028b`))).toBeUndefined();
  });
});

describe('findFrontmatter', () => {
  it('finds the fenced block, tolerating a BOM and trailing spaces', () => {
    expect(findFrontmatter(doc('\uFEFF--- ', 'boardy: 1', '---\t', 'x'))).toEqual({
      range: { start: 0, end: 3 },
      content: { start: 1, end: 2 },
    });
  });

  it('reports missing and unclosed frontmatter', () => {
    expect(findFrontmatter([])).toBeUndefined();
    expect(findFrontmatter(doc('# Title'))).toBeUndefined();
    expect(findFrontmatter(doc('---', 'boardy: 1'))).toBe('unclosed');
  });
});

describe('scanFences', () => {
  it('tracks backtick and tilde fences, honouring marker and length', () => {
    const lines = doc('a', '```ts', '~~~', '```', 'b', '~~~~', '~~~', '~~~~~', 'c');
    const { fences, opaque } = scanFences(lines, 0);
    expect(fences).toEqual([
      { open: 1, close: 3, marker: '`', length: 3 },
      { open: 5, close: 7, marker: '~', length: 4 },
    ]);
    expect([...opaque]).toEqual([0, 1, 1, 1, 0, 1, 1, 1, 0]);
  });

  it('runs an unclosed fence to the end and ignores invalid openers', () => {
    const lines = doc('``` a`b', '    ```', '```', '``` not a closer', 'x');
    const { fences, opaque } = scanFences(lines, 0);
    expect(fences).toEqual([{ open: 2, close: undefined, marker: '`', length: 3 }]);
    expect([...opaque]).toEqual([0, 0, 1, 1, 1]);
  });
});

describe('tokenize', () => {
  const full = doc(
    '---', //                      0
    'boardy: 1', //                1
    '---', //                      2
    '# Board', //                  3
    '### Notes', //                4
    '## Sprint 1', //              5
    'intro', //                    6
    '### T-1 First', //            7
    'status: ready', //            8
    'agent:backend-1', //          9
    'no colon here', //            10
    '', //                         11
    'Body.', //                    12
    '```', //                      13
    '### T-9 Not a task', //       14
    'Acceptance:', //              15
    '```', //                      16
    'Acceptance: ', //             17
    '- [ ] One', //                18
    '  continued', //              19
    '- [x] Two', //                20
    'Log:', //                     21
    '- 2026-11-30T21:04:00Z a: claimed', // 22
    '', //                         23
    'Log:', //                     24
    '#### Deep heading', //        25
    '### T-2 Second ##', //        26
    '```', //                      27
    'status: x', //                28
  );
  const cst = cstOf(full);

  it('builds frontmatter, preamble, sections and tasks', () => {
    expect(cst.frontmatter?.range).toEqual({ start: 0, end: 3 });
    expect(cst.preamble).toEqual({ start: 3, end: 5 });
    expect(cst.sections).toEqual([{ range: { start: 5, end: 7 }, heading: 5, title: 'Sprint 1' }]);
    expect(cst.tasks.map((t) => [t.id, t.title, t.range])).toEqual([
      ['T-1', 'First', { start: 7, end: 26 }],
      ['T-2', 'Second', { start: 26, end: 29 }],
    ]);
    expect(cst.newline).toBe('\n');
  });

  it('records every significant heading, skipping fenced ones', () => {
    expect(cst.headings.map((h) => [h.line, h.level])).toEqual([
      [3, 1],
      [4, 3],
      [5, 2],
      [7, 3],
      [25, 4],
      [26, 3],
    ]);
  });

  it('splits the field block lexically', () => {
    const [t1] = cst.tasks;
    expect(t1?.fieldBlock).toEqual({ start: 8, end: 11 });
    expect(t1?.fields).toEqual([
      { line: 8, key: 'status', value: 'ready', valueColumn: 9 },
      { line: 9, key: 'agent', value: 'backend-1', valueColumn: 7 },
      { line: 10, key: null, value: null, valueColumn: null },
    ]);
    expect(t1?.body).toEqual({ start: 11, end: 26 });
  });

  it('finds the first Acceptance and Log lists outside fences', () => {
    const [t1] = cst.tasks;
    expect(t1?.acceptance).toEqual({
      range: { start: 17, end: 21 },
      marker: 17,
      items: [
        { start: 18, end: 20 },
        { start: 20, end: 21 },
      ],
    });
    expect(t1?.log).toEqual({
      range: { start: 21, end: 23 },
      marker: 21,
      items: [{ start: 22, end: 23 }],
    });
  });

  it('ends a field block at a fence and handles a task at end of file', () => {
    const t2 = cst.tasks[1];
    expect(t2?.fields).toEqual([]);
    expect(t2?.fieldBlock).toEqual({ start: 27, end: 27 });
    expect(t2?.acceptance).toBeUndefined();
    expect(t2?.log).toBeUndefined();
  });

  it('ends a field block at a heading line', () => {
    const t = cstOf(doc('---', '---', '### T-1 A', '#### Sub', 'status: ready')).tasks[0];
    expect(t?.fieldBlock).toEqual({ start: 3, end: 3 });
  });

  it('keeps everything opaque when structure is disabled', () => {
    const lines = doc('---', 'boardy: 2', '---', '## S', '### T-1 A');
    const fm = findFrontmatter(lines);
    const opaque = tokenize(lines, typeof fm === 'object' ? fm : undefined, { structure: false });
    expect(opaque.preamble).toEqual({ start: 3, end: 5 });
    expect(opaque.sections).toEqual([]);
    expect(opaque.tasks).toEqual([]);
    expect(texts(opaque.lines, opaque.preamble)).toEqual(['## S', '### T-1 A']);
  });

  it('uses CRLF as the insertion newline for CRLF documents', () => {
    expect(cstOf(splitLines('---\r\n---\r\n')).newline).toBe('\r\n');
  });
});

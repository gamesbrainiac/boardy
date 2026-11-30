import { describe, expect, it } from 'vitest';
import { DEFAULT_COLUMNS, parse, serialize } from './board.js';
import { majorVersion } from './frontmatter.js';

const codes = (text: string) =>
  parse(text).diagnostics.map((d) => `${d.code}@${d.line}:${d.column}`);

describe('parse', () => {
  it('parses a minimal board', () => {
    const board = parse('---\nboardy: 1\ntitle: Plan\n---\n');
    expect(board.diagnostics).toEqual([]);
    expect(board.version).toBe(1);
    expect(board.title).toBe('Plan');
    expect(board.columns).toBe(DEFAULT_COLUMNS);
    expect(board.tasks).toEqual([]);
    expect(board.frontmatter?.data).toEqual({ boardy: 1, title: 'Plan' });
  });

  it('exposes tasks in document order', () => {
    const board = parse('---\nboardy: 1\n---\n### T-1 One\nstatus: ready\n\n### T-2 Two\n');
    expect(board.tasks.map((t) => [t.id, t.title, t.span.heading])).toEqual([
      ['T-1', 'One', 3],
      ['T-2', 'Two', 6],
    ]);
  });

  it('defers custom columns to the columns parser', () => {
    expect(parse('---\nboardy: 1\ncolumns: []\n---\n').columns).toEqual([]);
  });

  it('ignores a non-string title', () => {
    expect(parse('---\nboardy: 1\ntitle: [a]\n---\n').title).toBeUndefined();
  });

  describe('BD001 missing-frontmatter', () => {
    it.each([
      ['empty document', ''],
      ['no fence', '# Plan\n### T-1 A\n'],
      ['unclosed fence', '---\nboardy: 1\n### T-1 A\n'],
    ])('%s yields BD001 at line 1 and no tasks', (_, text) => {
      const board = parse(text);
      expect(codes(text)).toEqual(['BD001@1:1']);
      expect(board.tasks).toEqual([]);
      expect(board.frontmatter).toBeUndefined();
      expect(serialize(board)).toBe(text);
    });

    it('explains which case applies', () => {
      expect(parse('x').diagnostics[0]?.message).toContain('line 1 is not "---"');
      expect(parse('---\n').diagnostics[0]?.message).toContain('never closed');
    });
  });

  describe('BD002 unsupported-version', () => {
    it('reports the version value position and yields no tasks', () => {
      const board = parse('---\ntitle: X\nboardy:   2\n---\n### T-1 A\n');
      expect(codes('---\ntitle: X\nboardy:   2\n---\n')).toEqual(['BD002@3:11']);
      expect(board.diagnostics[0]?.message).toContain('version: 2.');
      expect(board.tasks).toEqual([]);
      expect(board.version).toBe(2);
    });

    it('reports a missing boardy key at the opening fence', () => {
      expect(codes('---\ntitle: X\n---\n')).toEqual(['BD002@1:1']);
      expect(codes('---\n---\n')).toEqual(['BD002@1:1']);
    });

    it('reports non-numeric versions', () => {
      expect(codes('---\nboardy: one\n---\n')).toEqual(['BD002@2:9']);
      expect(codes('---\nboardy:\n---\n')).toEqual(['BD002@2:8']);
      expect(codes('---\nboardy: [1]\n---\n')).toEqual(['BD002@2:9']);
    });

    it('accepts minor versions of major 1', () => {
      expect(codes('---\nboardy: 1.2\n---\n')).toEqual([]);
      expect(codes('---\nboardy: "1.0.3"\n---\n')).toEqual([]);
    });
  });

  describe('BD003 invalid-frontmatter', () => {
    it('reports YAML errors at their line and still parses tasks', () => {
      const text = '---\nboardy: 1\nboardy: 1\n---\n### T-1 A\nstatus: ready\n';
      expect(codes(text)).toEqual(['BD003@3:1']);
      expect(parse(text).tasks.map((t) => t.id)).toEqual(['T-1']);
      expect(parse(text).version).toBe(1);
    });

    it('reports an error at the end of the YAML on its last line', () => {
      expect(codes('---\nboardy: 1\ntitle: [x\n---\n')).toEqual(['BD003@3:10']);
    });

    it('reports a non-mapping frontmatter', () => {
      const board = parse('---\n- boardy\n---\n');
      expect(codes('---\n- boardy\n---\n')).toEqual(['BD003@1:1']);
      expect(board.frontmatter?.data).toEqual({});
    });

    it('reports unresolvable aliases', () => {
      expect(codes('---\nboardy: *v\n---\n')).toEqual(['BD003@1:1']);
    });
  });
});

describe('majorVersion', () => {
  it.each([
    [1, 1],
    [1.9, 1],
    ['1', 1],
    [' 2.1 ', 2],
    [-1, undefined],
    [Number.NaN, undefined],
    ['v1', undefined],
    [null, undefined],
  ])('%j -> %j', (value, major) => {
    expect(majorVersion(value)).toBe(major);
  });
});

describe('serialize', () => {
  it('returns the original bytes for an unmodified board', () => {
    const text = '\uFEFF---\r\nboardy: 1 \r\n---\n\n### T-1 A  \r\n```\n### T-2 B\n';
    expect(serialize(parse(text))).toBe(text);
  });
});

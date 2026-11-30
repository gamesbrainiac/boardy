import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { parseDuration } from './frontmatter.js';

const doc = (extra: string) => `---\nboardy: 1\ntitle: T\n${extra}---\n`;

describe('frontmatter model', () => {
  it('defaults lease to 30m and id_prefix to T', () => {
    const fm = parse(doc('')).frontmatter;
    expect(fm?.leaseMs).toBe(30 * 60_000);
    expect(fm?.idPrefix).toBe('T');
  });

  it('reads lease and id_prefix', () => {
    const fm = parse(doc('lease: 2h\nid_prefix: BUG\n')).frontmatter;
    expect(fm?.leaseMs).toBe(7_200_000);
    expect(fm?.idPrefix).toBe('BUG');
  });

  it('parses durations', () => {
    expect(parseDuration('30m')).toBe(1_800_000);
    expect(parseDuration('0m')).toBeUndefined();
    expect(parseDuration('5s')).toBeUndefined();
    expect(parseDuration(30)).toBeUndefined();
  });

  it('reports BD043 at the lease value for an invalid duration', () => {
    const board = parse(doc('lease: soon\n'));
    const d = board.diagnostics.find((x) => x.code === 'BD043');
    expect(d).toMatchObject({ severity: 'error', line: 4, column: 8 });
    expect(board.frontmatter?.leaseMs).toBe(30 * 60_000);
  });

  it('reports BD043 for a non-string lease', () => {
    expect(parse(doc('lease: 30\n')).diagnostics.map((d) => d.code)).toEqual(['BD043']);
    expect(parse(doc('lease:\n')).diagnostics.map((d) => d.code)).toEqual(['BD043']);
  });

  it('warns BD101 on unknown keys but not x- keys', () => {
    const diags = parse(doc('owner: a\nx-foo: b\n')).diagnostics;
    expect(diags.map((d) => [d.code, d.line])).toEqual([['BD101', 4]]);
  });
});

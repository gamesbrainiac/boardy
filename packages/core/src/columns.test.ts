import { describe, expect, it } from 'vitest';
import { DEFAULT_COLUMNS, parse } from './board.js';

const doc = (extra: string) => `---\nboardy: 1\ntitle: T\n${extra}---\n`;
const codes = (text: string) => parse(text).diagnostics.map((d) => `${d.code}@${d.line}`);

describe('columns', () => {
  it('defaults when the key is omitted', () => {
    expect(parse(doc('')).columns).toBe(DEFAULT_COLUMNS);
  });

  it('reads name and wip, ignoring invalid wip', () => {
    const { columns } = parse(
      doc(
        'columns:\n  - { id: a, kind: active, name: A, wip: 3 }\n  - { id: b, kind: done, wip: 0 }\n',
      ),
    );
    expect(columns).toEqual([
      { id: 'a', kind: 'active', name: 'A', wip: 3 },
      { id: 'b', kind: 'done' },
    ]);
  });

  it('reports BD010 and drops the column', () => {
    const board = parse(doc('columns:\n  - { id: qa, kind: testing }\n  - { id: x }\n'));
    expect(board.diagnostics.map((d) => `${d.code}@${d.line}`)).toEqual(['BD010@5', 'BD010@6']);
    expect(board.columns).toEqual([]);
  });

  it('reports BD011 for bad or missing ids and non-map entries', () => {
    expect(
      codes(doc('columns:\n  - { id: Bad, kind: done }\n  - { kind: done }\n  - nope\n')),
    ).toEqual(['BD011@5', 'BD011@6', 'BD011@7']);
  });

  it('reports BD012 for duplicate ids', () => {
    const board = parse(doc('columns:\n  - { id: a, kind: done }\n  - { id: a, kind: ready }\n'));
    expect(codes(doc('columns:\n  - { id: a, kind: done }\n  - { id: a, kind: ready }\n'))).toEqual(
      ['BD012@6'],
    );
    expect(board.columns).toHaveLength(1);
  });

  it('reports BD003 when columns is not a list', () => {
    expect(codes(doc('columns: nope\n'))).toEqual(['BD003@4']);
  });
});

describe('agents', () => {
  it('parses the registry with string fields only', () => {
    const { agents } = parse(
      doc('agents:\n  a: { model: m, role: r, name: N }\n  b: { model: 1 }\n  c: null\n'),
    );
    expect(agents.get('a')).toEqual({ model: 'm', role: 'r', name: 'N' });
    expect(agents.get('b')).toEqual({});
    expect(agents.get('c')).toEqual({});
  });

  it('is empty when absent or not a map', () => {
    expect(parse(doc('')).agents.size).toBe(0);
    expect(parse(doc('agents: [a]\n')).agents.size).toBe(0);
    expect(parse('nope').agents.size).toBe(0);
  });
});

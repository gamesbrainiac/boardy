import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { findCycles } from './deps.js';
import { validate } from './validate.js';

const head = '---\nboardy: 1\ntitle: T\n---\n\n';
const board = (tasks: [string, string[]][]) =>
  head +
  tasks
    .map(
      ([id, deps]) =>
        `### ${id} x\nstatus: ready\n${deps.length ? `depends: ${deps.join(', ')}\n` : ''}\n`,
    )
    .join('');
const cycles = (tasks: [string, string[]][]) =>
  validate(parse(board(tasks)))
    .filter((d) => d.code === 'BD032')
    .map((d) => d.message);

describe('findCycles', () => {
  it('finds nothing in an acyclic graph', () => {
    expect(findCycles([[1], [2], []])).toEqual([]);
  });
  it('reports a self-loop', () => {
    expect(findCycles([[0]])).toEqual([[0]]);
  });
  it('reports two disjoint cycles once each, from the lowest task', () => {
    expect(findCycles([[2], [3], [0], [1]])).toEqual([
      [0, 2],
      [1, 3],
    ]);
  });
  it('rotates a cycle entered mid-way to its lowest task', () => {
    expect(findCycles([[2], [2], [1]])).toEqual([[1, 2]]);
  });
  it('handles a 500-task chain and a 500-task ring without overflow', () => {
    const chain = Array.from({ length: 500 }, (_, i) => (i < 499 ? [i + 1] : []));
    expect(findCycles(chain)).toEqual([]);
    const ring = chain.map((e, i) => (i === 499 ? [0] : e));
    expect(findCycles(ring)).toHaveLength(1);
  });
});

describe('dependency diagnostics', () => {
  it('lists the cycle path', () => {
    const [m] = cycles([
      ['T-001', ['T-003']],
      ['T-002', ['T-001']],
      ['T-003', ['T-002']],
    ]);
    expect(m).toContain('T-001 → T-003 → T-002 → T-001');
  });
  it('treats a self-dependency as a cycle', () => {
    expect(cycles([['T-001', ['T-001']]])[0]).toContain('T-001 → T-001');
  });
  it('flags unknown dependencies and duplicate ids, ignoring the duplicate in the graph', () => {
    const codes = validate(
      parse(
        board([
          ['T-001', ['T-9']],
          ['T-001', []],
        ]),
      ),
    ).map((d) => d.code);
    expect(codes).toEqual(expect.arrayContaining(['BD030', 'BD031']));
  });
});

import { describe, expect, it } from 'vitest';
import { parse } from './board.js';

const head = '---\nboardy: 1\ntitle: P\n---\n';

describe('task fields', () => {
  it('splits lists, drops empties, keeps first duplicate and unknown/odd lines', () => {
    const { tasks } = parse(
      `${head}### A1-2 Title\nstatus: ready\nstatus: done\ndepends: T-1, ,T-2 ,\ntags:\nnote without colon\nx-foo: bar\n: nokey\n`,
    );
    const t = tasks[0];
    expect(t?.status).toBe('ready');
    expect(t?.depends).toEqual(['T-1', 'T-2']);
    expect(t?.tags).toEqual([]);
    expect(t?.unknownFields).toEqual([{ key: 'x-foo', value: 'bar', line: 10 }]);
  });

  it('treats an empty status as missing', () => {
    const board = parse(`${head}### T-1 A\nstatus:\n`);
    expect(board.diagnostics.map((d) => `${d.code}@${d.line}`)).toEqual(['BD020@5']);
  });
});

describe('heading diagnostics', () => {
  it('warns on level-3 headings without an ID, but not in fences or other levels', () => {
    const board = parse(`${head}### Notes\n#### Deep\n\`\`\`\n### Code\n\`\`\`\n`);
    expect(board.diagnostics.map((d) => `${d.code}@${d.line}`)).toEqual(['BD102@5']);
    expect(board.diagnostics[0]?.severity).toBe('warning');
  });

  it('emits no task diagnostics for unusable boards', () => {
    expect(parse('### Notes\n').diagnostics.map((d) => d.code)).toEqual(['BD001']);
    expect(parse('---\nboardy: 2\n---\n### Notes\n').diagnostics.map((d) => d.code)).toEqual([
      'BD002',
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { DIAGNOSTICS, FORMAT_VERSION, parse, serialize, validate } from './index.js';

describe('public API', () => {
  it('exposes the format version and registry', () => {
    expect(FORMAT_VERSION).toBe(1);
    expect(DIAGNOSTICS.BD001.name).toBe('missing-frontmatter');
  });

  it('round-trips through parse and serialize', () => {
    const text = '---\nboardy: 1\ntitle: Plan\n---\n';
    expect(serialize(parse(text))).toBe(text);
  });
});

describe('API stubs (until tasks 3.x)', () => {
  it('validate returns parse diagnostics', () => {
    const board = parse('---\nboardy: 1\n---\n');
    expect(validate(board)).toEqual(board.diagnostics);
  });
});

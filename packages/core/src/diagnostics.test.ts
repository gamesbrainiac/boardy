import { describe, expect, it } from 'vitest';
import { createDiagnostic, DIAGNOSTICS, formatMessage } from './diagnostics.js';

describe('diagnostics registry', () => {
  it('keys each entry by its code, with kebab-case names and range-consistent severity', () => {
    for (const [key, def] of Object.entries(DIAGNOSTICS)) {
      expect(def.code).toBe(key);
      expect(def.code).toMatch(/^BD\d{3}$/);
      expect(def.name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      const n = Number(def.code.slice(2));
      expect(def.severity).toBe(n < 100 ? 'error' : 'warning');
    }
  });

  it('has unique names', () => {
    const names = Object.values(DIAGNOSTICS).map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('createDiagnostic', () => {
  it('renders the template at a position', () => {
    expect(createDiagnostic('BD002', { line: 2, column: 9 }, { found: '2' })).toEqual({
      code: 'BD002',
      name: 'unsupported-version',
      severity: 'error',
      message: 'Unsupported board format version: 2. The supported major version is 1.',
      line: 2,
      column: 9,
    });
  });

  it('leaves unknown placeholders in place', () => {
    expect(formatMessage('{a} and {b}', { a: 'x' })).toBe('x and {b}');
    expect(createDiagnostic('BD003', { line: 1, column: 1 }).message).toContain('{detail}');
  });
});

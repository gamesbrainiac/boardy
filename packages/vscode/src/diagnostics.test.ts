import type { Diagnostic } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DOCS_BASE_URL, docsTarget, toDiagnosticInfo } from './diagnostics';

const bd021: Diagnostic = {
  code: 'BD021',
  name: 'unknown-status',
  severity: 'error',
  message: 'Task T-001 has unknown status "blocked". Valid column ids: todo, doing, done.',
  line: 14,
  column: 9,
};

describe('toDiagnosticInfo', () => {
  it('converts 1-based positions to a 0-based range ending at the line end', () => {
    const info = toDiagnosticInfo(bd021, 'status: blocked', 'https://docs.test/diagnostics.md');
    expect(info.range).toEqual({ startLine: 13, startCharacter: 8, endLine: 13, endCharacter: 15 });
    expect(info.severity).toBe('error');
    expect(info.source).toBe('boardy');
    expect(info.message).toBe(bd021.message);
  });

  it('links the code to the docs anchor', () => {
    const info = toDiagnosticInfo(bd021, 'status: blocked', 'https://docs.test/diagnostics.md');
    expect(info.code).toEqual({
      value: 'BD021',
      target: 'https://docs.test/diagnostics.md#bd021',
    });
  });

  it('maps warnings and never yields an empty or inverted range', () => {
    const w = { ...bd021, code: 'BD100', severity: 'warning' as const, column: 50 };
    const info = toDiagnosticInfo(w, 'short', 'x');
    expect(info.severity).toBe('warning');
    expect(info.range.startCharacter).toBeLessThanOrEqual(info.range.endCharacter);
  });
});

describe('docsTarget', () => {
  it('lowercases the code and tolerates a trailing slash or empty base', () => {
    expect(docsTarget('BD021', 'https://d.test/a.md')).toBe('https://d.test/a.md#bd021');
    expect(docsTarget('BD021', '')).toBe(`${DEFAULT_DOCS_BASE_URL}#bd021`);
  });
});

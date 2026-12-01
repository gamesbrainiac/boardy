import { describe, expect, it } from 'vitest';
import { driftOf, extractLiterals, parseWaiver, specStepText } from './literals.ts';

describe('extractLiterals', () => {
  it('extracts every class and strips backticks', () => {
    const lits = extractLiterals(
      'a task `T-007` fails with BD110 at 2026-12-01T10:00:00Z, colour #1a2b3c, "hello world", 42 times',
    );
    const values = lits.map((l) => l.value);
    expect(values).toEqual(
      expect.arrayContaining(['T-007', 'BD110', '2026-12-01T10:00:00Z', '#1a2b3c', 'hello world']),
    );
    expect(values).not.toContain('42');
    expect(values).not.toContain('`T-007`');
  });

  it('dedupes and classifies drift classes', () => {
    const lits = extractLiterals('`#123456` and #123456 and T-1 T-1');
    expect(lits.filter((l) => l.value === '#123456')).toHaveLength(1);
    expect(lits.find((l) => l.value === 'T-1')?.classes).toContain('task');
  });
});

describe('specStepText', () => {
  it('uses only step lines, not prose', () => {
    const raw = '- **GIVEN** a `x`\n- **WHEN** "y" runs\nprose `no`\n- **AND** BD101\n';
    expect(specStepText(raw)).toContain('`x`');
    expect(specStepText(raw)).toContain('BD101');
    expect(specStepText(raw)).not.toContain('prose');
  });
});

describe('parseWaiver', () => {
  it('accepts literal and reason', () => {
    expect(parseWaiver('# literal-waiver: #123456 — host theme uses rgb() form')).toEqual({
      literal: '#123456',
      reason: 'host theme uses rgb() form',
    });
  });
  it('rejects missing or short reasons', () => {
    expect(parseWaiver('# literal-waiver: T-007')).toMatchObject({
      error: expect.any(String),
    });
    expect(parseWaiver('# literal-waiver: T-007 — short')).toMatchObject({
      error: expect.any(String),
    });
  });
  it('ignores ordinary comments', () => {
    expect(parseWaiver('# just a comment')).toBeUndefined();
  });
});

describe('driftOf', () => {
  it('reports same-class extras only', () => {
    const spec = extractLiterals('`T-003`');
    expect(driftOf('T-003 T-099 BD200 #abc "free"', spec)).toEqual(['T-099', 'BD200', '#abc']);
  });
});

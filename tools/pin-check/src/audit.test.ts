import { describe, expect, it } from 'vitest';
import { evaluateAudit } from './audit.ts';

const now = new Date('2026-06-01T00:00:00Z');
const audit = {
  advisories: {
    '1001': {
      id: 1001,
      github_advisory_id: 'GHSA-aaaa-bbbb-cccc',
      module_name: 'left-pad',
      severity: 'high',
      title: 'Bad thing',
    },
    '1002': { id: 1002, module_name: 'lodash', severity: 'low', title: 'Minor' },
  },
};

describe('evaluateAudit', () => {
  it('fails on a high advisory with no allowlist entry and ignores low ones', () => {
    const r = evaluateAudit(audit, [], now);
    expect(r.failures).toHaveLength(1);
    expect(r.failures[0]).toContain('left-pad');
  });

  it('suppresses an advisory with an active entry (by id or GHSA)', () => {
    const byId = [{ id: '1001', reason: 'x', expires: '2026-12-01' }];
    const byGhsa = [{ id: 'GHSA-aaaa-bbbb-cccc', reason: 'x', expires: '2026-12-01' }];
    expect(evaluateAudit(audit, byId, now).failures).toEqual([]);
    expect(evaluateAudit(audit, byGhsa, now).failures).toEqual([]);
  });

  it('does not suppress once the entry has expired', () => {
    const r = evaluateAudit(audit, [{ id: '1001', reason: 'x', expires: '2026-05-31' }], now);
    expect(r.failures).toHaveLength(1);
    expect(r.expired).toHaveLength(1);
  });

  it('treats an invalid expiry as expired', () => {
    const r = evaluateAudit(audit, [{ id: '1001', reason: 'x', expires: 'never' }], now);
    expect(r.failures).toHaveLength(1);
  });

  it('passes on empty audit output', () => {
    expect(evaluateAudit({ advisories: {} }, [], now).failures).toEqual([]);
  });
});

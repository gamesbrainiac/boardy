import { describe, expect, it } from 'vitest';
import { type ChangeJson, collectSpecScenarios, type GherkinScenario, match } from './match.ts';

const req = (name: string, ...scenarios: string[]) => ({
  name,
  scenarios: scenarios.map((s) => ({ name: s })),
});
const gh = (capability: string, name: string, line = 1): GherkinScenario => ({
  capability,
  name,
  file: 'features/x.feature',
  line,
});
const added = (id: string, spec: string, ...scenarios: string[]): ChangeJson => ({
  id,
  deltas: [
    {
      spec,
      operation: 'ADDED',
      requirement: req(`R ${scenarios[0]}`, ...scenarios),
    },
  ],
});

describe('collectSpecScenarios', () => {
  it('subtracts REMOVED requirements from main specs and adds ADDED ones', () => {
    const specs = collectSpecScenarios(
      [{ id: 'a', requirements: [req('Old', 'S old'), req('Keep', 'S keep')] }],
      [
        {
          id: 'c',
          deltas: [
            { spec: 'a', operation: 'REMOVED', requirement: req('Old') },
            {
              spec: 'a',
              operation: 'ADDED',
              requirement: req('New', ' S new '),
            },
          ],
        },
      ],
    );
    expect(specs.map((s) => [s.name, s.origin])).toEqual([
      ['S keep', 'main'],
      ['S new', 'c'],
    ]);
  });
});

describe('match', () => {
  const main = [{ id: 'a', requirements: [req('R', 'One', 'Two')] }];

  it('reports full coverage', () => {
    const r = match(collectSpecScenarios(main, []), [gh('a', 'One'), gh('a', ' Two ')], {
      strict: false,
    });
    expect(r.ok).toBe(true);
    expect(r.summary).toEqual([
      {
        capability: 'a',
        total: 2,
        covered: 2,
        pending: 0,
        untested: 0,
        orphans: 0,
      },
    ]);
  });

  it('fails on untested main scenarios and suggests a close name', () => {
    const r = match(collectSpecScenarios(main, []), [gh('a', 'One'), gh('a', 'Twoo', 7)], {
      strict: false,
    });
    expect(r.ok).toBe(false);
    expect(r.untested).toMatchObject([{ capability: 'a', name: 'Two', suggestion: 'Twoo' }]);
    expect(r.orphans).toMatchObject([{ name: 'Twoo', line: 7, suggestion: 'Two' }]);
  });

  it('requires the capability to match', () => {
    const r = match(collectSpecScenarios(main, []), [gh('a', 'One'), gh('b', 'Two')], {
      strict: false,
    });
    expect(r.untested.map((m) => m.name)).toEqual(['Two']);
    expect(r.orphans.map((o) => o.capability)).toEqual(['b']);
  });

  it('treats change scenarios as pending unless strict', () => {
    const specs = collectSpecScenarios([], [added('c', 'x', 'Pend')]);
    expect(match(specs, [], { strict: false })).toMatchObject({ ok: true });
    expect(match(specs, [], { strict: false }).pending).toHaveLength(1);
    const strict = match(specs, [], { strict: true });
    expect(strict.ok).toBe(false);
    expect(strict.untested).toHaveLength(1);
  });

  it('limits scope and strictness to --change but still knows other changes', () => {
    const specs = collectSpecScenarios([], [added('c1', 'x', 'A'), added('c2', 'x', 'B')]);
    const r = match(specs, [gh('x', 'B')], { strict: true, change: 'c1' });
    expect(r.untested.map((m) => m.name)).toEqual(['A']);
    expect(r.orphans).toEqual([]);
    expect(r.summary).toHaveLength(1);
  });
});

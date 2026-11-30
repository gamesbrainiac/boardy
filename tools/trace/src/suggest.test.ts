import { describe, expect, it } from 'vitest';
import { closestName, levenshtein } from './suggest.ts';

describe('levenshtein', () => {
  it('is zero for equal strings', () => {
    expect(levenshtein('abc', 'abc')).toBe(0);
  });
  it('counts edits', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
  });
});

describe('closestName', () => {
  const names = ['Duplicate task IDs', 'Missing title', 'Undefined step fails the run'];
  it('suggests the nearest name', () => {
    expect(closestName('Duplicate task ID', names)).toBe('Duplicate task IDs');
    expect(closestName('duplicate Task ids', names)).toBe('Duplicate task IDs');
  });
  it('returns undefined when nothing is close or no candidates exist', () => {
    expect(closestName('Completely unrelated sentence here', names)).toBeUndefined();
    expect(closestName('x', [])).toBeUndefined();
  });
});

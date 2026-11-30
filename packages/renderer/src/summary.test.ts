import { describe, expect, it } from 'vitest';
import { describeSource } from './summary.js';

describe('describeSource', () => {
  it('reports the length of a non-empty source', () => {
    expect(describeSource('abc')).toBe('Source length: 3');
  });

  it('reports an empty board', () => {
    expect(describeSource('')).toBe('Empty board');
  });
});

import { describe, expect, it } from 'vitest';
import { exactTokens, formatTokens } from './format-tokens.js';

describe('formatTokens', () => {
  it.each([
    [0, '0'],
    [950, '950'],
    [999, '999'],
    [1000, '1k'],
    [1050, '1.1k'],
    [12340, '12.3k'],
    [999949, '999.9k'],
    [999950, '1M'],
    [1e6, '1M'],
    [1834221, '1.8M'],
  ])('%d -> %s', (n, out) => expect(formatTokens(n)).toBe(out));
  it('formats the exact count with separators', () => {
    expect(exactTokens(1834221)).toBe('1,834,221');
  });
});

import type { DerivedState } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { countStates, formatStatusText } from './status';

describe('formatStatusText', () => {
  it('renders the active, ready and stale counts with a project icon', () => {
    expect(formatStatusText({ active: 3, ready: 5, stale: 1 })).toBe(
      '$(project) 3 active · 5 ready · 1 stale',
    );
  });

  it('renders zero counts', () => {
    expect(formatStatusText({ active: 0, ready: 0, stale: 0 })).toBe(
      '$(project) 0 active · 0 ready · 0 stale',
    );
  });
});

describe('countStates', () => {
  it('counts claimed as active, plus ready and stale, and ignores other states', () => {
    const states = new Map<string, DerivedState>([
      ['T-1', 'claimed'],
      ['T-2', 'claimed'],
      ['T-3', 'claimed'],
      ['T-4', 'ready'],
      ['T-5', 'ready'],
      ['T-6', 'ready'],
      ['T-7', 'ready'],
      ['T-8', 'ready'],
      ['T-9', 'stale'],
      ['T-10', 'done'],
      ['T-11', 'blocked'],
      ['T-12', 'idle'],
    ]);
    expect(countStates(states)).toEqual({ active: 3, ready: 5, stale: 1 });
  });
});

import { describe, expect, it } from 'vitest';
import { createSlugger } from './slug.ts';

describe('createSlugger', () => {
  it.each([
    ['Installation', 'installation'],
    ['4. Agent registry', '4-agent-registry'],
    ['BD110 unknown-agent', 'bd110-unknown-agent'],
    ['4. The acceptance gate and --force', '4-the-acceptance-gate-and---force'],
    ['Step 0: register yourself, once', 'step-0-register-yourself-once'],
  ])('slugs %s like GitHub', (text, slug) => {
    expect(createSlugger()(text)).toBe(slug);
  });

  it('numbers repeated headings', () => {
    const slug = createSlugger();
    expect([slug('Usage'), slug('Usage'), slug('Usage')]).toEqual(['usage', 'usage-1', 'usage-2']);
  });

  it('never reuses an id that a literal heading already took', () => {
    const slug = createSlugger();
    expect([slug('Usage'), slug('Usage 1'), slug('Usage')]).toEqual([
      'usage',
      'usage-1',
      'usage-2',
    ]);
  });
});

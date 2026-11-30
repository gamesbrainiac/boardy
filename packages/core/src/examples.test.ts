import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { validate } from './validate.js';

const examplesDir = resolve(import.meta.dirname, '../../../examples');

const names = readdirSync(examplesDir)
  .filter((n) => n.endsWith('.board.md'))
  .sort();

describe('examples/*.board.md', () => {
  it('contains at least one example board', () => {
    expect(names.length).toBeGreaterThan(0);
  });

  it.each(names)('%s validates with zero errors', (name) => {
    const text = readFileSync(resolve(examplesDir, name), 'utf8');
    const errors = validate(parse(text)).filter((d) => d.severity === 'error');
    expect(errors).toEqual([]);
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'vitest';
import { parse } from './board.js';

// Design target: parse of the 500-task board under 5ms. Reported, not gated.
const fixture = readFileSync(
  resolve(import.meta.dirname, '..', 'bench', 'bench-500.board.md'),
  'utf8',
);

test('parse bench-500.board.md (500 tasks)', async ({ bench }) => {
  const result = await bench('parse bench-500.board.md', () => {
    parse(fixture);
  }).run();
  const meanMs = result.latency.mean;
  const verdict = meanMs < 5 ? 'within' : 'OVER';
  process.stdout.write(
    `parse bench-500: mean ${meanMs.toFixed(3)} ms (target < 5 ms, ${verdict} target)\n`,
  );
});

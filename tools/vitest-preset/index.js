import { defineConfig } from 'vitest/config';

/**
 * Build a Vitest config with v8 coverage and per-package coverage thresholds.
 *
 * @param {{ thresholds?: { lines?: number, functions?: number, branches?: number, statements?: number } }} [options]
 */
export function definePreset({ thresholds = {} } = {}) {
  return defineConfig({
    test: {
      passWithNoTests: true,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'lcov'],
        thresholds,
      },
    },
  });
}

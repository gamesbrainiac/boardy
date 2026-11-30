import { definePreset } from '@boardy/vitest-preset';
import { mergeConfig } from 'vitest/config';

// Unit tests live in src/; generated playwright-bdd specs must not run under Vitest.
export default mergeConfig(
  definePreset({
    thresholds: {
      lines: 80,
    },
  }),
  { test: { include: ['src/**/*.test.ts'] } },
);

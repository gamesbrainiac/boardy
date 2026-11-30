import { definePreset } from '@boardy/vitest-preset';

export default definePreset({
  thresholds: {
    lines: 90,
    branches: 85,
    functions: 90,
    statements: 90,
  },
});

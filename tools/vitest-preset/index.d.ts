import type { UserConfig } from 'vitest/config';

export interface CoverageThresholds {
  lines?: number;
  functions?: number;
  branches?: number;
  statements?: number;
}

export interface PresetOptions {
  thresholds?: CoverageThresholds;
}

export declare function definePreset(options?: PresetOptions): UserConfig;

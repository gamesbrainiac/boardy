/** Process exit codes (spec: Exit codes). */
export const ExitCode = {
  ok: 0,
  validation: 1,
  usage: 2,
  conflict: 3,
  lockTimeout: 4,
  notFound: 5,
} as const;

export type ErrorCode = 'validation' | 'usage' | 'conflict' | 'lock_timeout' | 'not_found';

const EXIT_BY_CODE: Record<ErrorCode, number> = {
  validation: ExitCode.validation,
  usage: ExitCode.usage,
  conflict: ExitCode.conflict,
  lock_timeout: ExitCode.lockTimeout,
  not_found: ExitCode.notFound,
};

/** An expected failure that maps to a documented exit code. */
export class CliError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    /** Extra human-readable lines (candidates, valid values, ...). */
    readonly details: readonly string[] = [],
  ) {
    super(message);
    this.name = 'CliError';
  }

  get exitCode(): number {
    return EXIT_BY_CODE[this.code];
  }
}

export const usageError = (message: string, details?: readonly string[]): CliError =>
  new CliError('usage', message, details);

/** Maps any thrown value to a CliError; unknown failures are reported as usage-independent exit 1. */
export function toCliError(err: unknown): CliError {
  if (err instanceof CliError) return err;
  return new CliError('validation', err instanceof Error ? err.message : String(err));
}

import { relative } from 'node:path';
import { type Diagnostic, validate } from '@boardy/core';
import { CliError, ExitCode } from '../errors.js';
import type { RunIo } from '../program.js';
import type { Reporter } from '../reporter.js';
import { loadBoard } from './board-io.js';

/** `boardy validate`: prints every diagnostic; returns 1 when any is an error, else 0. */
export function runValidate(file: string | undefined, io: RunIo, reporter: Reporter): number {
  const { path, board, now } = loadBoard(file, io);
  const diagnostics: Diagnostic[] = validate(board, { now });
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const code = errors > 0 ? ExitCode.validation : ExitCode.ok;
  if (reporter.json) {
    const data = { file: path, errors, warnings: diagnostics.length - errors };
    const list = diagnostics.map(({ code, severity, message, line }) => ({
      code,
      severity,
      message,
      line,
    }));
    if (errors > 0) {
      reporter.failure('validate', new CliError('validation', `${errors} error(s) found`), list);
    } else {
      reporter.success('validate', data, '', list);
    }
    return code;
  }
  const text = diagnostics
    .map(
      (d) =>
        `${relative(io.cwd, path) || path}:${d.line}:${d.column} ${d.code} ${d.severity}: ${d.message}`,
    )
    .join('\n');
  reporter.success('validate', {}, text);
  return code;
}

import type { CliError } from './errors.js';

export interface Diagnostic {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  line?: number;
}

export interface Writable {
  write(chunk: string): unknown;
}

export interface Reporter {
  readonly json: boolean;
  success(command: string, data: unknown, text: string, diagnostics?: readonly Diagnostic[]): void;
  failure(command: string, error: CliError, diagnostics?: readonly Diagnostic[]): void;
}

export interface ReporterOptions {
  json: boolean;
  stdout: Writable;
  stderr: Writable;
}

/** Text mode prints human output; JSON mode prints exactly one document to stdout. */
export function createReporter({ json, stdout, stderr }: ReporterOptions): Reporter {
  return {
    json,
    success(command, data, text, diagnostics) {
      if (json) {
        const doc: Record<string, unknown> = { ok: true, command, data };
        if (diagnostics?.length) doc.diagnostics = diagnostics;
        stdout.write(`${JSON.stringify(doc)}\n`);
      } else if (text) {
        stdout.write(text.endsWith('\n') ? text : `${text}\n`);
      }
    },
    failure(command, error, diagnostics) {
      if (json) {
        const doc: Record<string, unknown> = {
          ok: false,
          command,
          error: { code: error.code, message: error.message },
        };
        if (diagnostics?.length) doc.diagnostics = diagnostics;
        stdout.write(`${JSON.stringify(doc)}\n`);
        return;
      }
      const lines = [`error: ${error.message}`, ...error.details.map((d) => `  ${d}`)];
      for (const d of diagnostics ?? []) {
        lines.push(`${d.code} ${d.severity}${d.line ? ` line ${d.line}` : ''}: ${d.message}`);
      }
      stderr.write(`${lines.join('\n')}\n`);
    },
  };
}

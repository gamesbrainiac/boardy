import type { Diagnostic } from '@boardy/core';

export const DEFAULT_DOCS_BASE_URL =
  'https://github.com/boardy/boardy/blob/main/docs/diagnostics.md';
export const DIAGNOSTIC_SOURCE = 'boardy';

/** A vscode-free description of a Problems entry; `diagnostics-controller` maps it to vscode types. */
export interface DiagnosticInfo {
  severity: 'error' | 'warning';
  range: { startLine: number; startCharacter: number; endLine: number; endCharacter: number };
  message: string;
  source: typeof DIAGNOSTIC_SOURCE;
  code: { value: string; target: string };
}

/** Link to the code's section in the diagnostics docs. */
export function docsTarget(code: string, baseUrl: string): string {
  const base = baseUrl.trim() === '' ? DEFAULT_DOCS_BASE_URL : baseUrl.trim();
  return `${base}#${code.toLowerCase()}`;
}

/**
 * Converts a core diagnostic (1-based line/column) into a 0-based range from the reported
 * column to the end of that line.
 */
export function toDiagnosticInfo(
  d: Diagnostic,
  lineText: string,
  docsBaseUrl: string,
): DiagnosticInfo {
  const line = Math.max(d.line - 1, 0);
  const start = Math.min(Math.max(d.column - 1, 0), lineText.length);
  return {
    severity: d.severity,
    range: { startLine: line, startCharacter: start, endLine: line, endCharacter: lineText.length },
    message: d.message,
    source: DIAGNOSTIC_SOURCE,
    code: { value: d.code, target: docsTarget(d.code, docsBaseUrl) },
  };
}

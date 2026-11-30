/**
 * Acceptance and Log semantics layered on a task's list-section spans. Pure readers: the
 * source lines are never modified, and a malformed log line stays in the document.
 */

import type { ListSectionSpan } from './cst.js';
import { createDiagnostic, type Diagnostic } from './diagnostics.js';
import type { Line, LineRange } from './lines.js';

export interface AcceptanceItem {
  readonly text: string;
  readonly checked: boolean;
  /** 0-based source line. */
  readonly line: number;
}

export interface LogEntry {
  /** Raw ISO-8601 UTC timestamp text. */
  readonly timestamp: string;
  readonly agent: string;
  readonly message: string;
  /** 0-based source line. */
  readonly line: number;
}

export interface AcceptanceProgress {
  readonly done: number;
  readonly total: number;
}

const CHECKBOX = /^ {0,3}[-*+][ \t]+\[([ xX])\](?:[ \t]+(.*))?$/;
const LOG_ENTRY =
  /^ {0,3}[-*+][ \t]+(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)[ \t]+([^\s:]+):(?:[ \t]+(.*))?$/;
const ITEM_BULLET = /^ {0,3}[-*+](?:[ \t]+(.*))?$/;

function firstLines(
  lines: readonly Line[],
  section: ListSectionSpan | undefined,
): { line: number; text: string }[] {
  return (section?.items ?? []).map((item: LineRange) => ({
    line: item.start,
    text: (lines[item.start] as Line).text,
  }));
}

/** Checklist items of an Acceptance section; items that are not `[ ]`/`[x]` are skipped. */
export function readAcceptance(
  lines: readonly Line[],
  section: ListSectionSpan | undefined,
): AcceptanceItem[] {
  const out: AcceptanceItem[] = [];
  for (const { line, text } of firstLines(lines, section)) {
    const m = CHECKBOX.exec(text);
    if (m) out.push({ text: (m[2] ?? '').trim(), checked: m[1] !== ' ', line });
  }
  return out;
}

export function acceptanceProgress(items: readonly AcceptanceItem[]): AcceptanceProgress {
  return { done: items.filter((i) => i.checked).length, total: items.length };
}

/** Log entries of a Log section, plus BD103 for every item that does not match the shape. */
export function readLog(
  lines: readonly Line[],
  section: ListSectionSpan | undefined,
): { entries: LogEntry[]; diagnostics: Diagnostic[] } {
  const entries: LogEntry[] = [];
  const diagnostics: Diagnostic[] = [];
  for (const { line, text } of firstLines(lines, section)) {
    const m = LOG_ENTRY.exec(text);
    if (m) {
      entries.push({
        timestamp: m[1] as string,
        agent: m[2] as string,
        message: (m[3] ?? '').trim(),
        line,
      });
    } else {
      const shown = (ITEM_BULLET.exec(text)?.[1] ?? '').trim();
      diagnostics.push(createDiagnostic('BD103', { line: line + 1, column: 1 }, { text: shown }));
    }
  }
  return { entries, diagnostics };
}

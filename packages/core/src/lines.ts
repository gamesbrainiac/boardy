/**
 * The bottom layer of the CST: the document as an array of lines, each keeping the exact
 * terminator it had in the source. `joinLines(splitLines(text)) === text` for every string,
 * which is what makes the round-trip lossless by construction.
 */

/** A line terminator as found in the source; `''` only on a last line without a newline. */
export type LineEnding = '' | '\n' | '\r\n' | '\r';

/** One source line: its content (without terminator) and its original terminator. */
export interface Line {
  readonly text: string;
  readonly eol: LineEnding;
}

/** A half-open range of 0-based line indices `[start, end)` into `Cst.lines`. */
export interface LineRange {
  readonly start: number;
  readonly end: number;
}

const TERMINATOR = /\r\n|\n|\r/g;

/**
 * Split text into lines, recognising LF, CRLF and lone CR (as CommonMark does). A final
 * terminator does not produce an empty trailing line, and `''` yields no lines at all.
 */
export function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (const match of text.matchAll(TERMINATOR)) {
    lines.push({ text: text.slice(start, match.index), eol: match[0] as LineEnding });
    start = match.index + match[0].length;
  }
  if (start < text.length) lines.push({ text: text.slice(start), eol: '' });
  return lines;
}

/** Concatenate lines with their original terminators: the inverse of `splitLines`. */
export function joinLines(lines: readonly Line[]): string {
  let out = '';
  for (const line of lines) out += line.text + line.eol;
  return out;
}

/** The document's preferred newline: the first terminator found, else LF. */
export function detectNewline(lines: readonly Line[]): Exclude<LineEnding, ''> {
  for (const line of lines) if (line.eol !== '') return line.eol;
  return '\n';
}

/** True for an empty or whitespace-only line (spaces and tabs). */
export function isBlank(text: string): boolean {
  return /^[ \t]*$/.test(text);
}

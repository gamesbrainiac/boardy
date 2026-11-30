import { describe, expect, it } from 'vitest';
import { detectNewline, isBlank, joinLines, splitLines } from './lines.js';

describe('splitLines', () => {
  it('yields no lines for empty text', () => {
    expect(splitLines('')).toEqual([]);
  });

  it('keeps each original terminator, including lone CR', () => {
    expect(splitLines('a\nb\r\nc\rd')).toEqual([
      { text: 'a', eol: '\n' },
      { text: 'b', eol: '\r\n' },
      { text: 'c', eol: '\r' },
      { text: 'd', eol: '' },
    ]);
  });

  it('does not add an empty line after a final terminator', () => {
    expect(splitLines('a\n\n')).toEqual([
      { text: 'a', eol: '\n' },
      { text: '', eol: '\n' },
    ]);
  });

  it('round-trips through joinLines', () => {
    for (const text of ['', 'x', 'x\n', '\r\n\r\n', 'a  \r\nb\t\n\rc']) {
      expect(joinLines(splitLines(text))).toBe(text);
    }
  });
});

describe('detectNewline', () => {
  it('uses the first terminator, defaulting to LF', () => {
    expect(detectNewline(splitLines('a\r\nb\n'))).toBe('\r\n');
    expect(detectNewline(splitLines('no newline'))).toBe('\n');
  });
});

describe('isBlank', () => {
  it('accepts spaces and tabs only', () => {
    expect(isBlank('')).toBe(true);
    expect(isBlank(' \t ')).toBe(true);
    expect(isBlank(' x')).toBe(false);
  });
});

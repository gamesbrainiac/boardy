import { describe, expect, it } from 'vitest';
import { parse } from './board.js';

const board = (body: string) => parse(`---\nboardy: 1\n---\n\n### T-1 x\nstatus: doing\n\n${body}`);

describe('acceptance and log sections', () => {
  it('reads checklist items, skipping non-checkbox items', () => {
    const t = board('Acceptance:\n- [x] a\n- plain\n- [ ] b\n- [X]\n\nafter\n').tasks[0];
    expect(t?.acceptance.map((i) => [i.text, i.checked])).toEqual([
      ['a', true],
      ['b', false],
      ['', true],
    ]);
    expect(t?.acceptanceProgress).toEqual({ done: 2, total: 3 });
  });

  it('ends at the first non-item line and handles absent sections', () => {
    const t = board('Acceptance:\n- [x] a\n  more\nprose\n- [ ] b\n').tasks[0];
    expect(t?.acceptanceProgress).toEqual({ done: 1, total: 1 });
    expect(board('nothing').tasks[0]?.acceptanceProgress).toEqual({ done: 0, total: 0 });
  });

  it('parses log entries and reports BD103 for bad lines', () => {
    const b = board(
      'Log:\n- 2026-11-30T21:04:00Z a-1: claimed\n- 2026-11-30T21:05:00Z a-1:\n- bad\n-\n',
    );
    expect(b.tasks[0]?.log.map((e) => [e.agent, e.message, e.line])).toEqual([
      ['a-1', 'claimed', 8],
      ['a-1', '', 9],
    ]);
    expect(b.diagnostics.filter((d) => d.code === 'BD103').map((d) => d.line)).toEqual([11, 12]);
  });

  it('does not treat an indented fence line as a continuation', () => {
    const t = board('Acceptance:\n- [ ] a\n  ```\n  - [x] b\n  ```\n').tasks[0];
    expect(t?.acceptance).toHaveLength(1);
  });
});

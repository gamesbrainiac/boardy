import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { logNewestFirst, shortTime, taskBodyMarkdown } from './boardy-drawer.js';

const board = parse(
  [
    '---',
    'boardy: 1',
    'title: B',
    '---',
    '',
    '### T-001 One',
    'status: backlog',
    'priority: high',
    '',
    'Intro *text*.',
    '',
    'Acceptance:',
    '- [x] done item',
    '- [ ] open item',
    '',
    'Middle paragraph.',
    '',
    'Log:',
    '- 2026-11-30T21:04:00Z a: first',
    '- 2026-11-30T21:30:00Z b: second',
    '- 2026-11-30T21:30:00Z c: same time, later line',
    '- 2026-11-29T08:00:00Z d: oldest',
    '',
    'Trailing.',
    '',
    '### T-002 Two',
    'status: backlog',
    '',
  ].join('\n'),
);

describe('taskBodyMarkdown', () => {
  it('returns the body without the field block, acceptance and log sections', () => {
    const t = board.tasks[0];
    if (!t) throw new Error('missing task');
    const body = taskBodyMarkdown(board.cst.lines, t);
    expect(body).toContain('Intro *text*.');
    expect(body).toContain('Middle paragraph.');
    expect(body).toContain('Trailing.');
    expect(body).not.toContain('status:');
    expect(body).not.toContain('Acceptance:');
    expect(body).not.toContain('done item');
    expect(body).not.toContain('Log:');
    expect(body).not.toContain('first');
    expect(body).not.toContain('T-002');
  });

  it('is empty for a task without body text', () => {
    const t = board.tasks[1];
    if (!t) throw new Error('missing task');
    expect(taskBodyMarkdown(board.cst.lines, t).trim()).toBe('');
  });
});

describe('logNewestFirst', () => {
  it('orders by timestamp descending, later lines first on ties, without mutating', () => {
    const t = board.tasks[0];
    if (!t) throw new Error('missing task');
    const before = t.log.map((e) => e.agent);
    expect(logNewestFirst(t.log).map((e) => e.agent)).toEqual(['c', 'b', 'a', 'd']);
    expect(t.log.map((e) => e.agent)).toEqual(before);
  });

  it('puts unparseable timestamps last', () => {
    const entries = [
      { timestamp: 'garbage', agent: 'x', message: '', line: 1 },
      { timestamp: '2026-01-01T00:00:00Z', agent: 'y', message: '', line: 2 },
    ];
    expect(logNewestFirst(entries).map((e) => e.agent)).toEqual(['y', 'x']);
  });
});

describe('shortTime', () => {
  it('shortens UTC timestamps and keeps anything else as written', () => {
    expect(shortTime('2026-11-30T21:04:00Z')).toBe('2026-11-30 21:04 UTC');
    expect(shortTime('2026-11-30T21:04Z')).toBe('2026-11-30 21:04 UTC');
    expect(shortTime('2026-11-30T21:04:00+02:00')).toBe('2026-11-30T21:04:00+02:00');
  });
});

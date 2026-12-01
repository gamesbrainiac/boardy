import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { relativeTime, toTimeline } from './timeline-model.js';

const NOW = new Date('2026-11-30T21:34:00Z');
const head = '---\nboardy: 1\ncolumns:\n  - { id: todo, kind: backlog }\n---\n\n';
const task = (id: string, group: string | undefined, log: string[]) =>
  `### ${id} t\nstatus: todo\n${group ? `group: ${group}\n` : ''}\nLog:\n${log.map((l) => `- ${l}`).join('\n')}\n\n`;
const board = (...tasks: string[]) => parse(head + tasks.join(''));

describe('relativeTime', () => {
  it('uses the compact form', () => {
    const at = (s: number) => relativeTime(NOW.getTime() - s * 1000, NOW);
    expect(at(30)).toBe('30s ago');
    expect(at(30 * 60)).toBe('30m ago');
    expect(at(5 * 3600)).toBe('5h ago');
    expect(at(3 * 86400)).toBe('3d ago');
    expect(at(-10)).toBe('0s ago');
  });
});

describe('toTimeline', () => {
  const b = board(
    task('T-001', 'g1', [
      '2026-11-30T21:04:00Z a: first',
      'not a log line',
      '2026-11-29T10:00:00Z b: older',
    ]),
    task('T-002', 'g2', ['2026-11-30T22:10:00Z b: second', '2026-11-30T21:04:00Z a: tie']),
  );

  it('merges newest first, ties by file order, grouped by UTC day', () => {
    const t = toTimeline(b, NOW);
    expect(t.days.map((d) => d.day)).toEqual(['2026-11-30', '2026-11-29']);
    expect(t.days[0]?.entries.map((e) => e.message)).toEqual(['second', 'first', 'tie']);
    expect(t.days[0]?.entries[0]).toMatchObject({
      taskId: 'T-002',
      agent: 'b',
      relative: '0s ago',
    });
    expect(t.days[0]?.entries[1]?.relative).toBe('30m ago');
    expect(t.total).toBe(4);
    expect(t.hasMore).toBe(false);
  });

  it('filters by agent and group', () => {
    expect(toTimeline(b, NOW, { agent: 'b' }).days.flatMap((d) => d.entries).length).toBe(2);
    const g = toTimeline(b, NOW, { group: 'g1' }).days.flatMap((d) => d.entries);
    expect(g.map((e) => e.taskId)).toEqual(['T-001', 'T-001']);
    expect(toTimeline(b, NOW, { agent: 'a', group: 'g2' }).total).toBe(1);
  });

  it('lists agents and groups for the filter controls', () => {
    const t = toTimeline(b, NOW);
    expect(t.agents).toEqual(['a', 'b']);
    expect(t.groups).toEqual(['g1', 'g2']);
  });

  it('caps at 500 entries and flags hasMore', () => {
    const lines = Array.from({ length: 600 }, (_, i) => {
      const s = String(i % 60).padStart(2, '0');
      const m = String(Math.floor(i / 60)).padStart(2, '0');
      return `2026-11-30T10:${m}:${s}Z a: m${i}`;
    });
    const t = toTimeline(board(task('T-001', undefined, lines)), NOW);
    expect(t.days.flatMap((d) => d.entries)).toHaveLength(500);
    expect(t.total).toBe(600);
    expect(t.hasMore).toBe(true);
    expect(toTimeline(board(task('T-001', undefined, lines)), NOW, {}, 600).hasMore).toBe(false);
  });
});

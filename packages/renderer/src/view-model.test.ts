import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { resolveBoard, toViewModel } from './view-model.js';

const NOW = new Date('2026-11-30T21:30:00Z');

const head = (extra = '') => `---\nboardy: 1\ntitle: Plan\n${extra}---\n\n`;
const vm = (text: string, now = NOW) => toViewModel(parse(text), now);

describe('toViewModel header', () => {
  it('shows the title and counts per derived state', () => {
    const text = `${head()}### T-001 A\nstatus: done\n\n### T-002 B\nstatus: ready\n\n### T-003 C\nstatus: doing\nagent: a-1\nlease: 2026-11-30T22:00:00Z\n\n### T-004 D\nstatus: doing\nagent: a-2\nlease: 2026-11-30T20:00:00Z\n\n### T-005 E\nstatus: ready\ndepends: T-003\n\n### T-006 F\nstatus: doing\n`;
    const { header } = vm(text);
    expect(header.title).toBe('Plan');
    expect(header.counts).toEqual({
      ready: 1,
      blocked: 1,
      claimed: 1,
      stale: 1,
      done: 1,
      idle: 1,
    });
  });

  it('falls back to an empty title and zero progress on an empty board', () => {
    const { header } = toViewModel(parse('no frontmatter'), NOW);
    expect(header.title).toBe('');
    expect(header.progress).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('excludes cancelled tasks from the progress denominator', () => {
    const tasks = [
      ...Array.from({ length: 4 }, (_, i) => `### T-10${i} d\nstatus: done\n`),
      ...Array.from({ length: 2 }, (_, i) => `### T-20${i} c\nstatus: cancelled\n`),
      ...Array.from({ length: 4 }, (_, i) => `### T-30${i} o\nstatus: backlog\n`),
    ].join('\n');
    expect(vm(head() + tasks).header.progress).toEqual({ done: 4, total: 8, percent: 50 });
  });

  it('rounds the percentage', () => {
    const text = `${head()}### T-001 a\nstatus: done\n\n### T-002 b\nstatus: backlog\n\n### T-003 c\nstatus: backlog\n`;
    expect(vm(text).header.progress.percent).toBe(33);
  });
});

describe('toViewModel columns', () => {
  const cols = `columns:\n  - id: todo\n    kind: backlog\n    name: To do\n  - id: doing\n    kind: active\n    wip: 2\n  - id: fin\n    kind: done\n`;

  it('keeps frontmatter order, labels by name else id, and counts', () => {
    const text = `${head(cols)}### T-001 a\nstatus: todo\n\n### T-002 b\nstatus: todo\n`;
    const { columns } = vm(text);
    expect(columns.map((c) => [c.id, c.name, c.count])).toEqual([
      ['todo', 'To do', 2],
      ['doing', 'doing', 0],
      ['fin', 'fin', 0],
    ]);
  });

  it('flags WIP exceeded as count/wip', () => {
    const text = `${head(cols)}${[1, 2, 3].map((n) => `### T-00${n} t\nstatus: doing\n`).join('\n')}`;
    const doing = vm(text).columns[1];
    expect(doing?.wip).toEqual({ limit: 2, label: '3/2', exceeded: true });
  });

  it('does not flag WIP at the limit and has no wip when unset', () => {
    const text = `${head(cols)}### T-001 t\nstatus: doing\n\n### T-002 t\nstatus: doing\n`;
    const { columns } = vm(text);
    expect(columns[1]?.wip).toEqual({ limit: 2, label: '2/2', exceeded: false });
    expect(columns[0]?.wip).toBeUndefined();
  });

  it('adds an Unknown status column after the defined ones, only when needed', () => {
    const withLimbo = vm(`${head()}### T-001 t\nstatus: limbo\n\n### T-002 u\n`);
    const last = withLimbo.columns.at(-1);
    expect(last).toMatchObject({ id: 'unknown', name: 'Unknown status', unknown: true, count: 2 });
    expect(withLimbo.columns).toHaveLength(7);
    expect(vm(`${head()}### T-001 t\nstatus: done\n`).columns.some((c) => c.unknown)).toBe(false);
  });
});

describe('toViewModel cards', () => {
  it('keeps document order and carries card fields', () => {
    const text = `${head()}### T-002 Second\nstatus: doing\nagent: backend-1\nlease: 2026-11-30T22:00:00Z\npriority: high\ngroup: api\n\nAcceptance:\n- [x] one\n- [ ] two\n- [ ] three\n\n### T-001 First\nstatus: backlog\n`;
    const { cards } = vm(text);
    expect(cards.map((c) => c.id)).toEqual(['T-002', 'T-001']);
    expect(cards[0]).toMatchObject({
      title: 'Second',
      columnId: 'doing',
      state: 'claimed',
      priority: 'high',
      group: 'api',
      agent: 'backend-1',
      acceptance: { done: 1, total: 3 },
      blockers: [],
      line: 6,
    });
    expect(cards[1]?.state).toBe('ready');
  });

  it('lists only unsatisfied dependencies as blockers, including missing ones', () => {
    const text = `${head()}### T-001 a\nstatus: done\n\n### T-003 b\nstatus: doing\n\n### T-005 c\nstatus: backlog\ndepends: T-003, T-001, T-999\n`;
    const card = vm(text).cards.find((c) => c.id === 'T-005');
    expect(card?.state).toBe('blocked');
    expect(card?.blockers).toEqual(['T-003', 'T-999']);
  });

  it('places tasks with unknown or missing status in the unknown column', () => {
    const { cards } = vm(`${head()}### T-001 t\nstatus: limbo\n\n### T-002 u\n`);
    expect(cards.map((c) => c.columnId)).toEqual(['unknown', 'unknown']);
  });

  it('uses now to derive stale', () => {
    const text = `${head()}### T-001 t\nstatus: doing\nagent: a\nlease: 2026-11-30T21:00:00Z\n`;
    expect(vm(text, new Date('2026-11-30T20:59:50Z')).cards[0]?.state).toBe('claimed');
    expect(vm(text, new Date('2026-11-30T21:00:30Z')).cards[0]?.state).toBe('stale');
  });
});

describe('resolveBoard', () => {
  const a = `${head()}### T-001 a\n`;
  const b = `${head()}### T-001 a\n\n### T-002 b\n`;

  it('parses source text', () => {
    expect(resolveBoard({ source: b }).tasks).toHaveLength(2);
  });

  it('prefers the board model over source', () => {
    expect(resolveBoard({ source: b, board: parse(a) }).tasks).toHaveLength(1);
  });

  it('yields an empty board with neither', () => {
    expect(resolveBoard({}).tasks).toEqual([]);
  });
});

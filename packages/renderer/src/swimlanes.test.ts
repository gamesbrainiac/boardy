import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { toLanes } from './swimlanes.js';
import { toViewModel } from './view-model.js';

const NOW = new Date('2026-11-30T21:30:00Z');
const vmOf = (tasks: string) =>
  toViewModel(
    parse(
      `---\nboardy: 1\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\n  - { id: done, kind: done }\n---\n\n${tasks}`,
    ),
    NOW,
  );
const task = (id: string, extra: string) => `### ${id} t\nstatus: todo\n${extra}\n`;

describe('toLanes', () => {
  const vm = vmOf(
    [
      task('T-001', 'agent: a\ngroup: ui'),
      task('T-002', 'agent: b\ngroup: api'),
      task('T-003', 'agent: a'),
      task('T-004', ''),
    ].join('\n'),
  );

  it('none yields a single lane with all cards', () => {
    const lanes = toLanes(vm, 'none');
    expect(lanes).toHaveLength(1);
    expect(lanes[0]?.cards.map((c) => c.id)).toEqual(['T-001', 'T-002', 'T-003', 'T-004']);
    expect(lanes[0]?.key).toBeUndefined();
  });

  it('orders agent lanes by first appearance with (none) last', () => {
    const lanes = toLanes(vm, 'agent');
    expect(lanes.map((l) => l.label)).toEqual(['a', 'b', '(none)']);
    expect(lanes[0]?.cards.map((c) => c.id)).toEqual(['T-001', 'T-003']);
    expect(lanes[2]?.cards.map((c) => c.id)).toEqual(['T-004']);
  });

  it('puts (none) last even when the first task lacks the key', () => {
    const lanes = toLanes(vm, 'group');
    expect(lanes.map((l) => l.label)).toEqual(['ui', 'api', '(none)']);
    const first = toLanes(vmOf(`${task('T-1', '')}\n${task('T-2', 'group: x')}`), 'group');
    expect(first.map((l) => l.label)).toEqual(['x', '(none)']);
  });

  it('gives every lane all columns in order, even when empty', () => {
    for (const lane of toLanes(vm, 'group'))
      expect(lane.columns.map((c) => c.id)).toEqual(['todo', 'doing', 'done']);
    expect(toLanes(vm, 'agent')[1]?.columns[0]?.cards.map((c) => c.id)).toEqual(['T-002']);
  });

  it('omits the (none) lane when every task has the key', () => {
    const all = vmOf(task('T-1', 'agent: a'));
    expect(toLanes(all, 'agent').map((l) => l.label)).toEqual(['a']);
  });

  it('yields one lane for an empty board', () => {
    expect(toLanes(vmOf(''), 'agent')).toHaveLength(1);
  });
});

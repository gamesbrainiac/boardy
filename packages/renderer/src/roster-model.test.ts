import { parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { toRoster } from './roster-model.js';
import { toViewModel } from './view-model.js';

const NOW = new Date('2026-11-30T21:30:00Z');
const src = (tasks: string) =>
  `---\nboardy: 1\ncolumns:\n  - { id: todo, kind: backlog }\n  - { id: doing, kind: active }\n  - { id: done, kind: done }\nagents:\n  a-1: { model: sonnet, role: api, name: Ann }\n  a-2: {}\n---\n\n${tasks}`;
const roster = (tasks: string) => {
  const board = parse(src(tasks));
  return toRoster(board, toViewModel(board, NOW));
};
const FUT = '2026-11-30T23:30:00Z';
const PAST = '2026-11-30T20:00:00Z';

describe('toRoster', () => {
  it('lists registry agents with details and adds unregistered ones', () => {
    const r = roster(`### T-1 x\nstatus: doing\nagent: z-9\nlease: ${FUT}\n`);
    expect(r.map((e) => e.id)).toEqual(['a-1', 'a-2', 'z-9']);
    expect(r[0]).toMatchObject({ name: 'Ann', role: 'api', model: 'sonnet', status: 'idle' });
    expect(r[2]).toMatchObject({ status: 'active', taskIds: ['T-1'] });
  });

  it('is stale when all claims are stale, active when any is live', () => {
    const stale = roster(`### T-1 x\nstatus: doing\nagent: a-1\nlease: ${PAST}\n`);
    expect(stale[0]).toMatchObject({ status: 'stale', taskIds: ['T-1'] });
    const mixed = roster(
      `### T-1 x\nstatus: doing\nagent: a-1\nlease: ${PAST}\n\n### T-2 y\nstatus: doing\nagent: a-1\nlease: ${FUT}\n`,
    );
    expect(mixed[0]).toMatchObject({ status: 'active', taskIds: ['T-1', 'T-2'] });
  });

  it('is idle with no current task for finished work', () => {
    const r = roster('### T-1 x\nstatus: done\nagent: a-2\n');
    expect(r[1]).toMatchObject({ status: 'idle', taskIds: [] });
  });
});

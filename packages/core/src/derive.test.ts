import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { derive } from './derive.js';

const NOW = new Date('2026-11-30T21:30:00Z');

function states(tasks: string, now = NOW): Record<string, string> {
  const board = parse(`---\nboardy: 1\ntitle: T\n---\n\n${tasks}`);
  return Object.fromEntries(derive(board, now));
}

describe('derive precedence', () => {
  it('1. done and cancelled columns are done, even with an agent or open deps', () => {
    const s = states(
      [
        '### T-1 a\nstatus: done\nagent: a-1\nlease: 2026-11-30T21:00:00Z\ndepends: T-3\n',
        '### T-2 b\nstatus: cancelled\n',
        '### T-3 c\nstatus: backlog\n',
      ].join('\n'),
    );
    expect(s).toMatchObject({ 'T-1': 'done', 'T-2': 'done' });
  });

  it('2. stale beats claimed and blocked', () => {
    const s = states(
      '### T-1 a\nstatus: doing\nagent: a-1\nlease: 2026-11-30T21:00:00Z\ndepends: T-2\n\n### T-2 b\nstatus: backlog\n',
    );
    expect(s['T-1']).toBe('stale');
  });

  it('3. a live lease is claimed, also when blocked; lease equal to now is not stale', () => {
    const s = states(
      [
        '### T-1 a\nstatus: doing\nagent: a-1\nlease: 2026-11-30T22:00:00Z\ndepends: T-3\n',
        '### T-2 b\nstatus: doing\nagent: a-1\nlease: 2026-11-30T21:30:00Z\n',
        '### T-3 c\nstatus: backlog\n',
      ].join('\n'),
    );
    expect(s).toMatchObject({ 'T-1': 'claimed', 'T-2': 'claimed' });
  });

  it('3. an agent with a missing or malformed lease is claimed, not stale', () => {
    const s = states(
      '### T-1 a\nstatus: doing\nagent: a-1\n\n### T-2 b\nstatus: doing\nagent: a-1\nlease: soon\n',
    );
    expect(s).toMatchObject({ 'T-1': 'claimed', 'T-2': 'claimed' });
  });

  it('4. blocked beats ready; only done satisfies; cancelled, unknown and missing do not', () => {
    const s = states(
      [
        '### T-1 a\nstatus: done\n',
        '### T-2 b\nstatus: cancelled\n',
        '### T-3 c\nstatus: ready\ndepends: T-1\n',
        '### T-4 d\nstatus: ready\ndepends: T-1, T-2\n',
        '### T-5 e\nstatus: ready\ndepends: T-9\n',
        '### T-6 f\nstatus: doing\ndepends: T-2\n',
      ].join('\n'),
    );
    expect(s).toMatchObject({
      'T-3': 'ready',
      'T-4': 'blocked',
      'T-5': 'blocked',
      'T-6': 'blocked',
    });
  });

  it('5. backlog and ready columns are ready', () => {
    const s = states('### T-1 a\nstatus: backlog\n\n### T-2 b\nstatus: ready\n');
    expect(s).toMatchObject({ 'T-1': 'ready', 'T-2': 'ready' });
  });

  it('6. active and review columns are idle', () => {
    const s = states('### T-1 a\nstatus: doing\n\n### T-2 b\nstatus: review\n');
    expect(s).toMatchObject({ 'T-1': 'idle', 'T-2': 'idle' });
  });

  it('unknown or missing status has no kind: idle, but claim and blocked rules still apply', () => {
    const s = states(
      [
        '### T-1 a\nstatus: nope\n',
        '### T-2 b\n',
        '### T-3 c\nstatus: nope\nagent: a-1\nlease: 2026-11-30T21:00:00Z\n',
        '### T-4 d\nstatus: nope\ndepends: T-1\n',
      ].join('\n'),
    );
    expect(s).toEqual({ 'T-1': 'idle', 'T-2': 'idle', 'T-3': 'stale', 'T-4': 'blocked' });
  });

  it('uses the first of duplicate ids and respects custom column ids', () => {
    const board = parse(
      '---\nboardy: 1\ncolumns:\n  - {id: todo, kind: backlog}\n  - {id: fin, kind: done}\n---\n\n### T-1 a\nstatus: fin\n\n### T-1 dup\nstatus: todo\n\n### T-2 b\nstatus: todo\ndepends: T-1\n',
    );
    const s = derive(board, NOW);
    expect(s.get('T-1')).toBe('done');
    expect(s.get('T-2')).toBe('ready');
    expect(s.size).toBe(2);
  });
});

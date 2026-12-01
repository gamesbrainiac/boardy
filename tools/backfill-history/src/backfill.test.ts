import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { history, parse } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { planBackfill, runBackfill } from './backfill.ts';

const NOW = new Date('2026-12-01T10:00:00Z');

function tasksMd(ticked: readonly string[]): string {
  const line = (n: string) =>
    `- [${ticked.includes(n) ? 'x' : ' '}] ${n} [model:sonnet] [after:-] Do ${n}; verify: ok`;
  return `## 1. Group\n\n${['1.1', '1.2', '1.3', '1.4', '1.5'].map(line).join('\n')}\n`;
}

function git(cwd: string, date: string | undefined, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
      ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
    },
  }).trim();
}

function write(root: string, rel: string, text: string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
}

function task(id: string, ref: string | undefined, depends = '', log = ''): string {
  return [
    `### ${id} Task ${id}`,
    'status: done',
    ...(depends ? [`depends: ${depends}`] : []),
    'x-model: sonnet',
    ...(ref ? [`x-openspec: foo#${ref}`] : []),
    '',
    ...(log ? ['Log:', log] : []),
    '',
  ].join('\n');
}

const BOARD = [
  '---',
  'boardy: 1',
  'agents:',
  '  sonnet-1: { model: sonnet }',
  '  orchestrator: { role: orchestrator }',
  '---',
  '',
  '# Board',
  '',
  task('T-101', '1.1'),
  // listed before its prerequisite T-103, same tick commit as T-103
  task('T-104', '1.4', 'T-103'),
  task('T-102', '1.2'),
  task('T-103', '1.3'),
  // already has a done event: skipped
  task('T-105', '1.5', '', '- 2026-11-01T00:00:00Z sonnet-1: done'),
  // never ticked anywhere
  task('T-106', '1.6'),
  // no x-openspec
  task('T-107', undefined),
].join('\n');

/**
 * C1 (10:00+01:00 = 09:00Z): active path, 1.1 ticked.
 * checkpoint (11:00Z, off-branch child of C1): 1.2 ticked.
 * C2 (12:00Z): moves the change to archive, ticks 1.2, 1.3, 1.4 and 1.5.
 */
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'backfill-'));
  git(root, undefined, 'init', '-q', '-b', 'main');
  write(root, 'boardy.board.md', BOARD);
  write(root, 'openspec/changes/foo/tasks.md', tasksMd(['1.1']));
  git(root, undefined, 'add', '-A');
  git(root, '2026-11-30T10:00:00+01:00', 'commit', '-q', '-m', 'c1');
  const c1 = git(root, undefined, 'rev-parse', 'HEAD');

  write(root, 'openspec/changes/foo/tasks.md', tasksMd(['1.1', '1.2']));
  git(root, undefined, 'add', '-A');
  git(root, '2026-11-30T11:00:00Z', 'commit', '-q', '-m', 'checkpoint');
  git(root, undefined, 'update-ref', 'refs/checkpoints/snap', 'HEAD');
  git(root, undefined, 'reset', '-q', '--hard', c1);

  mkdirSync(join(root, 'openspec/changes/archive'), { recursive: true });
  git(root, undefined, 'mv', 'openspec/changes/foo', 'openspec/changes/archive/2026-11-30-foo');
  write(
    root,
    'openspec/changes/archive/2026-11-30-foo/tasks.md',
    tasksMd(['1.1', '1.2', '1.3', '1.4', '1.5']),
  );
  git(root, undefined, 'add', '-A');
  git(root, '2026-11-30T12:00:00Z', 'commit', '-q', '-m', 'c2 archive');
  return root;
}

const byId = (plan: ReturnType<typeof planBackfill>) =>
  Object.fromEntries(plan.entries.map((e) => [e.taskId, e]));

describe('planBackfill', () => {
  it('detects the first tick and converts the commit time to UTC', () => {
    const root = fixture();
    const plan = planBackfill(root, parse(readFileSync(join(root, 'boardy.board.md'), 'utf8')));
    expect(byId(plan)['T-101']).toMatchObject({
      timestamp: '2026-11-30T09:00:00Z',
      agent: 'sonnet-1',
    });
  });

  it('follows the change into the archive path', () => {
    const root = fixture();
    const plan = planBackfill(root, parse(readFileSync(join(root, 'boardy.board.md'), 'utf8')));
    expect(byId(plan)['T-103']?.timestamp).toBe('2026-11-30T12:00:00Z');
  });

  it('uses a checkpoint ref when it shows the tick before any branch commit', () => {
    const root = fixture();
    const plan = planBackfill(root, parse(readFileSync(join(root, 'boardy.board.md'), 'utf8')));
    expect(byId(plan)['T-102']?.timestamp).toBe('2026-11-30T11:00:00Z');
  });

  it('skips tasks with a done event and reports the unresolved with reasons', () => {
    const root = fixture();
    const plan = planBackfill(root, parse(readFileSync(join(root, 'boardy.board.md'), 'utf8')));
    expect(byId(plan)['T-105']).toBeUndefined();
    expect(plan.unresolved.map((u) => u.taskId).sort()).toEqual(['T-106', 'T-107']);
    expect(plan.unresolved.find((u) => u.taskId === 'T-106')?.reason).toMatch(/never ticked/);
    expect(plan.unresolved.find((u) => u.taskId === 'T-107')?.reason).toMatch(/x-openspec/);
  });

  it('orders appends within a timestamp by dependency', () => {
    const root = fixture();
    const plan = planBackfill(root, parse(readFileSync(join(root, 'boardy.board.md'), 'utf8')));
    const ids = plan.entries.map((e) => e.taskId);
    expect(ids.indexOf('T-103')).toBeLessThan(ids.indexOf('T-104'));
    expect(ids[0]).toBe('T-101');
  });
});

describe('runBackfill', () => {
  it('appends done entries through the transaction and is idempotent', async () => {
    const root = fixture();
    const boardPath = join(root, 'boardy.board.md');
    const first = await runBackfill({ root, boardPath, now: NOW, dryRun: false });
    expect(first.entries).toHaveLength(4);
    const board = parse(readFileSync(boardPath, 'utf8'));
    const done = history(board).events.filter((e) => e.kind === 'done');
    expect(done.map((e) => e.taskId).sort()).toEqual(['T-101', 'T-102', 'T-103', 'T-104', 'T-105']);
    expect(board.tasks.find((t) => t.id === 'T-102')?.log.at(-1)).toMatchObject({
      timestamp: '2026-11-30T11:00:00Z',
      agent: 'sonnet-1',
      message: 'done',
    });
    const after = readFileSync(boardPath, 'utf8');
    const second = await runBackfill({ root, boardPath, now: NOW, dryRun: false });
    expect(second.entries).toEqual([]);
    expect(readFileSync(boardPath, 'utf8')).toBe(after);
  });

  it('dry-run writes nothing', async () => {
    const root = fixture();
    const boardPath = join(root, 'boardy.board.md');
    const before = readFileSync(boardPath, 'utf8');
    const plan = await runBackfill({ root, boardPath, now: NOW, dryRun: true });
    expect(plan.entries).toHaveLength(4);
    expect(readFileSync(boardPath, 'utf8')).toBe(before);
  });
});

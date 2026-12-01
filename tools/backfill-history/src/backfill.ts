/**
 * Backfill `done` Log entries for tasks that were synced in already done: the entry time is the
 * commit time of the first git revision (branch commit or `refs/checkpoints/*` snapshot) where the
 * task's tasks.md checkbox is ticked. Tasks that cannot be resolved are reported, never guessed.
 */
import { readFile } from 'node:fs/promises';
import { appendLog, type Board, history, parse, type Task } from '@boardy/core';
import { withBoardTransaction } from '../../../packages/cli/src/transaction.ts';
import { branchRevisions, checkpointRevisions, type Revision, tasksAt } from './git.ts';

export interface BackfillEntry {
  readonly taskId: string;
  /** ISO-8601 UTC, second precision. */
  readonly timestamp: string;
  /** `<x-model>-1`. */
  readonly agent: string;
  /** Revision the tick was found in. */
  readonly sha: string;
}

export interface Unresolved {
  readonly taskId: string;
  readonly reason: string;
}

export interface BackfillPlan {
  /** In append order: by timestamp, prerequisites first within a timestamp. */
  readonly entries: readonly BackfillEntry[];
  readonly unresolved: readonly Unresolved[];
}

const REF = /^([a-z0-9][a-z0-9-]*)#(\d+\.\d+)$/;

function field(task: Task, key: string): string | undefined {
  return task.unknownFields.find((f) => f.key === key)?.value.trim();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Revisions that can show a tick for `change`, oldest first (checkpoints merged in by time). */
function candidates(root: string, change: string, checkpoints: readonly Revision[]): Revision[] {
  const seen = new Set<string>();
  const all: Revision[] = [];
  for (const r of [...branchRevisions(root, change), ...checkpoints]) {
    if (seen.has(r.sha)) continue;
    seen.add(r.sha);
    all.push(r);
  }
  return all.sort((a, b) => a.ms - b.ms); // stable: branch order breaks ties
}

export function planBackfill(root: string, board: Board): BackfillPlan {
  const hist = history(board);
  const hasDone = new Set(hist.events.filter((e) => e.kind === 'done').map((e) => e.taskId));
  const doneColumns = new Set(board.columns.filter((c) => c.kind === 'done').map((c) => c.id));
  const checkpoints = checkpointRevisions(root);
  const revCache = new Map<string, Revision[]>();
  const textCache = new Map<string, string | undefined>();

  const entries: BackfillEntry[] = [];
  const unresolved: Unresolved[] = [];

  for (const task of board.tasks) {
    if (hasDone.has(task.id)) continue;
    if (task.status === undefined || !doneColumns.has(task.status)) continue;
    const ref = field(task, 'x-openspec');
    if (!ref) {
      unresolved.push({ taskId: task.id, reason: 'no x-openspec field' });
      continue;
    }
    const m = REF.exec(ref);
    if (!m) {
      unresolved.push({ taskId: task.id, reason: `malformed x-openspec "${ref}"` });
      continue;
    }
    const [, change, num] = m as unknown as [string, string, string];
    const model = field(task, 'x-model');
    if (!model || !/^[a-z0-9][a-z0-9-]*$/.test(model)) {
      unresolved.push({ taskId: task.id, reason: 'no usable x-model field' });
      continue;
    }
    let revs = revCache.get(change);
    if (!revs) {
      revs = candidates(root, change, checkpoints);
      revCache.set(change, revs);
    }
    const ticked = new RegExp(`^- \\[[xX]\\] ${escapeRe(num)}[ \\t]`, 'm');
    let seenFile = false;
    let hit: Revision | undefined;
    for (const rev of revs) {
      const key = `${change}\0${rev.sha}`;
      if (!textCache.has(key)) textCache.set(key, tasksAt(root, rev.sha, change));
      const text = textCache.get(key);
      if (text === undefined) continue;
      seenFile = true;
      if (ticked.test(text)) {
        hit = rev;
        break;
      }
    }
    if (!hit) {
      unresolved.push({
        taskId: task.id,
        reason: seenFile
          ? `${ref} never ticked in any revision`
          : `no tasks.md for change "${change}" in git history`,
      });
      continue;
    }
    entries.push({ taskId: task.id, timestamp: hit.time, agent: `${model}-1`, sha: hit.sha });
  }
  return { entries: orderEntries(board, entries), unresolved };
}

/** Sort by timestamp; within one timestamp, topological on `depends` (ties in board order). */
function orderEntries(board: Board, entries: readonly BackfillEntry[]): BackfillEntry[] {
  const index = new Map(board.tasks.map((t, i) => [t.id, i]));
  const depends = new Map(board.tasks.map((t) => [t.id, t.depends]));
  const groups = new Map<string, BackfillEntry[]>();
  for (const e of entries) groups.set(e.timestamp, [...(groups.get(e.timestamp) ?? []), e]);
  const out: BackfillEntry[] = [];
  for (const ts of [...groups.keys()].sort()) {
    const pending = [...(groups.get(ts) as BackfillEntry[])].sort(
      (a, b) => (index.get(a.taskId) ?? 0) - (index.get(b.taskId) ?? 0),
    );
    const ids = new Set(pending.map((e) => e.taskId));
    while (pending.length > 0) {
      // Transitive prerequisites count: an entry waits for any pending task it depends on.
      const next = pending.findIndex(
        (e) => !pending.some((o) => o !== e && reaches(e.taskId, o.taskId, depends, ids)),
      );
      out.push(...pending.splice(next === -1 ? 0 : next, 1)); // a cycle falls back to board order
    }
  }
  return out;
}

function reaches(
  from: string,
  to: string,
  depends: ReadonlyMap<string, readonly string[]>,
  _ids: ReadonlySet<string>,
): boolean {
  const seen = new Set<string>();
  const stack = [...(depends.get(from) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(depends.get(id) ?? []));
  }
  return false;
}

export interface BackfillOptions {
  readonly root: string;
  readonly boardPath: string;
  readonly now: Date;
  readonly dryRun: boolean;
}

/** Plan against the board and, unless `dryRun`, append the entries in one transaction. */
export async function runBackfill(options: BackfillOptions): Promise<BackfillPlan> {
  const { root, boardPath, now } = options;
  if (options.dryRun) return planBackfill(root, parse(await readFile(boardPath, 'utf8')));
  const { result } = await withBoardTransaction(
    { path: boardPath, agent: 'orchestrator', now, env: process.env },
    (board) => {
      const plan = planBackfill(root, board);
      let next = board;
      for (const e of plan.entries) {
        next = appendLog(next, e.taskId, {
          timestamp: e.timestamp,
          agent: e.agent,
          message: 'done',
        });
      }
      return { board: next, result: plan, log: [] };
    },
  );
  return result;
}

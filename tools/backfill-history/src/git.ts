import { execFileSync } from 'node:child_process';

export interface Revision {
  readonly sha: string;
  /** Committer time as ISO-8601 UTC at second precision, e.g. `2026-11-30T09:00:00Z`. */
  readonly time: string;
  readonly ms: number;
}

function git(root: string, args: readonly string[]): string {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
}

function parseRevisions(out: string): Revision[] {
  const revs: Revision[] = [];
  for (const line of out.split('\n')) {
    const [sha, iso] = line.split('\t');
    if (!sha || !iso) continue;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) continue;
    revs.push({ sha, ms, time: new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z') });
  }
  return revs;
}

/** Branch commits (oldest first) touching the change's tasks.md at its active or archived path. */
export function branchRevisions(root: string, change: string): Revision[] {
  return parseRevisions(
    git(root, [
      'log',
      '--reverse',
      '--format=%H%x09%cI',
      '--',
      `:(glob)openspec/changes/${change}/tasks.md`,
      `:(glob)openspec/changes/archive/*-${change}/tasks.md`,
    ]),
  );
}

/** Commits reachable from `refs/checkpoints/*` but not from HEAD (snapshots off the branch). */
export function checkpointRevisions(root: string): Revision[] {
  const refs = git(root, ['for-each-ref', '--format=%(refname)', 'refs/checkpoints'])
    .split('\n')
    .filter(Boolean);
  if (refs.length === 0) return [];
  return parseRevisions(
    git(root, ['rev-list', '--format=%H%x09%cI', '--no-commit-header', ...refs, '--not', 'HEAD']),
  );
}

/** The change's tasks.md text at `rev`, from the active path or the dated archive path. */
export function tasksAt(root: string, rev: string, change: string): string | undefined {
  const active = git(root, ['show', `${rev}:openspec/changes/${change}/tasks.md`]);
  if (active) return active;
  const archived = git(root, ['ls-tree', '--name-only', `${rev}:openspec/changes/archive`])
    .split('\n')
    .filter((name) => name.endsWith(`-${change}`) && /^\d{4}-\d\d-\d\d-/.test(name))
    .sort();
  for (const dir of archived.reverse()) {
    const text = git(root, ['show', `${rev}:openspec/changes/archive/${dir}/tasks.md`]);
    if (text) return text;
  }
  return undefined;
}

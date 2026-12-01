import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ChangeJson, MainSpecJson } from './match.ts';

const run = promisify(execFile);

async function openspecJson<T>(cwd: string, args: string[]): Promise<T> {
  const { stdout } = await run('openspec', args, {
    cwd,
    maxBuffer: 64 * 1024 * 1024,
  });
  const start = stdout.indexOf('{');
  return JSON.parse(stdout.slice(start)) as T;
}

/** Scenarios of main specs and active changes as reported by the OpenSpec CLI. */
export async function readOpenspec(
  cwd: string,
): Promise<{ mains: MainSpecJson[]; changes: ChangeJson[] }> {
  const specList = await openspecJson<{ specs: { id: string }[] }>(cwd, [
    'list',
    '--specs',
    '--json',
  ]);
  const changeList = await openspecJson<{ changes: { name: string }[] }>(cwd, ['list', '--json']);
  const mains = await Promise.all(
    specList.specs.map((s) =>
      openspecJson<MainSpecJson>(cwd, ['show', s.id, '--type', 'spec', '--json']),
    ),
  );
  const changes = await Promise.all(
    changeList.changes.map((c) =>
      openspecJson<ChangeJson>(cwd, [
        'show',
        c.name,
        '--type',
        'change',
        '--json',
        '--deltas-only',
      ]),
    ),
  );
  return { mains, changes };
}

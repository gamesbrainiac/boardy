import assert from 'node:assert/strict';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { AfterStep, BeforeStep, Given, Then, When } from '@cucumber/cucumber';
import { type Board, setField } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';

/** Steps that run a command: the board directory is snapshotted before them and timed. */
const COMMAND_STEP = /^I run ["']|in a board transaction$/;

interface CommandSnapshot {
  files: Map<string, string>;
  startedAt: number;
  finishedAt?: number;
}

const snapshots = new WeakMap<BoardyWorld, CommandSnapshot>();

async function snapshotDir(dir: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isFile()) files.set(entry.name, await readFile(join(dir, entry.name), 'utf8'));
  }
  return files;
}

BeforeStep(async function (this: BoardyWorld, { pickleStep }) {
  if (!COMMAND_STEP.test(pickleStep.text)) return;
  const files = await snapshotDir(await this.createTmpDir());
  snapshots.set(this, { files, startedAt: performance.now() });
});

AfterStep(function (this: BoardyWorld, { pickleStep }) {
  const snapshot = snapshots.get(this);
  if (snapshot && COMMAND_STEP.test(pickleStep.text)) snapshot.finishedAt = performance.now();
});

Given(
  /^a lock (?:file )?on "([^"]+)" held by agent "([^"]+)" (?:acquired|with acquiredAt) (\d+) seconds ago$/,
  async function (this: BoardyWorld, board: string, agent: string, secs: string) {
    const seconds = Number(secs);
    const now = this.cliNow === undefined ? Date.now() : Date.parse(this.cliNow);
    // The holder is this (live) test process.
    const metadata = {
      pid: process.pid,
      host: hostname(),
      agent,
      acquiredAt: new Date(now - seconds * 1000).toISOString(),
    };
    await writeFile(
      join(await this.createTmpDir(), `${board}.lock`),
      `${JSON.stringify(metadata)}\n`,
    );
  },
);

Then(
  /^no (?:lock|<board>\.lock) file remains next to "([^"]+)"$/,
  async function (this: BoardyWorld, board: string) {
    await assertNoLock(this, board);
  },
);

async function assertNoLock(world: BoardyWorld, board: string): Promise<void> {
  const leftovers = (await readdir(await world.createTmpDir())).filter(
    (name) =>
      name.startsWith(`${board}.lock`) || name.startsWith(`.${board}.`) || name.endsWith('.tmp'),
  );
  assert.deepEqual(leftovers, [], `left behind: ${leftovers.join(', ')}`);
}

Then('the file {string} is unchanged', async function (this: BoardyWorld, name: string) {
  const snapshot = snapshots.get(this);
  assert.ok(snapshot, 'no command has been run: add a "When I run" step first');
  const before = snapshot.files.get(name);
  assert.notEqual(before, undefined, `${name} did not exist before the command`);
  const after = await readFile(join(await this.createTmpDir(), name), 'utf8');
  assert.equal(after, before);
});

Then('the command finished within {int} ms', function (this: BoardyWorld, ms: number) {
  const snapshot = snapshots.get(this);
  assert.ok(snapshot?.finishedAt !== undefined, 'no command has been run');
  const took = snapshot.finishedAt - snapshot.startedAt;
  assert.ok(took <= ms, `the command took ${Math.round(took)} ms`);
});

Then(
  'the last log entry of task {string} in {string} is {string}',
  async function (this: BoardyWorld, id: string, name: string, expected: string) {
    const lines = (await readFile(join(await this.createTmpDir(), name), 'utf8')).split('\n');
    const start = lines.findIndex((l) => l.startsWith(`### ${id} `) || l === `### ${id}`);
    assert.notEqual(start, -1, `task ${id} not found in ${name}`);
    let last: string | undefined;
    for (let i = start + 1; i < lines.length && !/^#{1,3} /.test(lines[i] as string); i++) {
      const m = /^- (\d{4}-\d\d-\d\dT\S+ [a-z0-9][a-z0-9_-]*: .*)$/.exec(lines[i] as string);
      if (m) last = m[1];
    }
    assert.equal(last, expected);
  },
);

/**
 * Runs a pure board command through the CLI's real `withBoardTransaction` against the scenario's
 * board, recording exit code and output like a CLI run. Used for the pipeline guarantees whose
 * spec examples name commands that land in later tasks (`add`, `move`).
 */
async function runTransaction(
  world: BoardyWorld,
  name: string,
  agent: string,
  command: (board: Board) => { board: Board; taskId: string; message: string },
): Promise<void> {
  const { withBoardTransaction, failureDiagnostics } = await import(
    '../../../packages/cli/src/transaction.ts'
  );
  const { createReporter } = await import('../../../packages/cli/src/reporter.ts');
  const { toCliError } = await import('../../../packages/cli/src/errors.ts');
  let stdout = '';
  let stderr = '';
  const reporter = createReporter({
    json: false,
    stdout: { write: (s: string) => (stdout += s) },
    stderr: { write: (s: string) => (stderr += s) },
  });
  let exitCode = 0;
  try {
    await withBoardTransaction(
      {
        path: join(await world.createTmpDir(), name),
        agent,
        now: new Date(world.cliNow ?? Date.now()),
        env: world.cliEnv,
        onWarning: (message: string) => (stderr += `${message}\n`),
      },
      (board: Board) => {
        const { board: next, taskId, message } = command(board);
        return { board: next, result: null, log: [{ taskId, message }] };
      },
    );
  } catch (error) {
    const cliError = toCliError(error);
    reporter.failure('transaction', cliError, failureDiagnostics(error));
    exitCode = cliError.exitCode;
  }
  world.result = { exitCode, stdout, stderr };
}

When(
  'agent {string} moves task {string} to {string} in {string} in a board transaction',
  async function (this: BoardyWorld, agent: string, id: string, column: string, name: string) {
    await runTransaction(this, name, agent, (board) => ({
      board: setField(board, id, 'status', column),
      taskId: id,
      message: `moved to ${column}`,
    }));
  },
);

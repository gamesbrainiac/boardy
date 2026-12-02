import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import { parse, validate } from '../../../packages/core/src/index.ts';
import type { BoardyWorld } from '../../support/world.ts';
import type { ReaderReport, WriterReport } from '../../workers/torn-write.ts';
import { boardyArgs, cliEnvironment, cliPath } from '../cli/cli.steps.ts';

const workers = resolve(import.meta.dirname, '../../workers');
const barrierRun = join(workers, 'barrier-run.mjs');
const tornWrite = join(workers, 'torn-write.ts');

/** Lead time between the last process reporting ready and the shared start. */
const START_DELAY_MS = 50;

interface ConcurrentRun {
  agent: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface TornWriteRun {
  writer: WriterReport;
  reader: ReaderReport;
}

const concurrentRuns = new WeakMap<BoardyWorld, ConcurrentRun[]>();
const tornWriteRuns = new WeakMap<BoardyWorld, TornWriteRun>();

interface Started {
  child: ChildProcess;
  ready: Promise<void>;
  done: Promise<{ exitCode: number; stdout: string; stderr: string }>;
}

/** Spawn a process with an IPC channel that reports 'ready' and waits for the start time. */
function startBarrierProcess(
  args: string[],
  cwd: string,
  env: Record<string, string | undefined>,
): Started {
  const child = spawn(process.execPath, args, {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr?.on('data', (chunk) => {
    stderr += chunk;
  });
  const done = new Promise<{ exitCode: number; stdout: string; stderr: string }>(
    (resolveDone, reject) => {
      child.on('error', reject);
      child.on('close', (code) => resolveDone({ exitCode: code ?? -1, stdout, stderr }));
    },
  );
  const ready = new Promise<void>((resolveReady, reject) => {
    child.once('message', () => resolveReady());
    child.once('close', () => reject(new Error(`process exited before the barrier:\n${stderr}`)));
  });
  return { child, ready, done };
}

/** Wait until every process is at the barrier, then release them all at one wall-clock time. */
async function releaseTogether(started: Started[]): Promise<void> {
  await Promise.all(started.map((s) => s.ready));
  const at = Date.now() + START_DELAY_MS;
  for (const { child } of started) child.send({ at });
}

function runs(world: BoardyWorld): ConcurrentRun[] {
  const r = concurrentRuns.get(world);
  assert.ok(r, 'no concurrent run: add a "When agents ... concurrently run" step first');
  return r;
}

function describeRuns(list: ConcurrentRun[]): string {
  return list
    .map((r) => `${r.agent}: exit ${r.exitCode}\n  stdout: ${r.stdout}\n  stderr: ${r.stderr}`)
    .join('\n');
}

/** Agent -> task id claimed, from each successful run's JSON output. */
function reportedClaims(world: BoardyWorld): Map<string, string> {
  const claims = new Map<string, string>();
  for (const r of runs(world)) {
    if (r.exitCode !== 0) continue;
    // `claim` reports { task: <id>, ... }; `next --claim` reports { task: {...}, claim: { task } }.
    const { data } = JSON.parse(r.stdout) as { data: { task?: unknown; claim?: { task: string } } };
    const id = typeof data.task === 'string' ? data.task : data.claim?.task;
    assert.ok(id, `${r.agent} succeeded without claiming a task: ${r.stdout}`);
    claims.set(r.agent, id);
  }
  return claims;
}

async function loadBoard(world: BoardyWorld, name: string) {
  const text = await readFile(join(await world.createTmpDir(), name), 'utf8');
  return { text, board: parse(text) };
}

Given(
  /^a board file "([^"]+)" with (\d+) ready tasks(?: of (\d+) KB each)?$/,
  async function (this: BoardyWorld, name: string, count: string, kb: string | undefined) {
    const lines = ['---', 'boardy: 1', 'title: Stress', '---', ''];
    for (let i = 1; i <= Number(count); i++) {
      const id = `T-${String(i).padStart(3, '0')}`;
      lines.push(`### ${id} Task ${i}`, 'status: ready', '');
      if (kb !== undefined) {
        // Filler description lines, so a torn write has plenty of bytes to tear.
        const filler = `Filler text for ${id} so the board is large enough to be written in pieces.`;
        const target = Number(kb) * 1024;
        let size = 0;
        for (let n = 1; size < target; n++) {
          const line = `${filler} Line ${n}.`;
          lines.push(line);
          size += line.length + 1;
        }
        lines.push('');
      }
    }
    await this.writeFile(name, `${lines.join('\n')}\n`);
  },
);

When(
  'agents {string} concurrently run {string}',
  async function (this: BoardyWorld, agentList: string, line: string) {
    const agents = agentList.split(',').map((a) => a.trim());
    const cwd = this.cliCwd ?? (await this.createTmpDir());
    const env = cliEnvironment(this);
    const started = agents.map((agent) =>
      startBarrierProcess(
        [barrierRun, cliPath, ...boardyArgs(line.replaceAll('<agent>', agent))],
        cwd,
        env,
      ),
    );
    await releaseTogether(started);
    const results = await Promise.all(started.map((s) => s.done));
    concurrentRuns.set(
      this,
      results.map((r, i) => ({ agent: agents[i] as string, ...r })),
    );
  },
);

Then('every concurrent run exits with code {int}', function (this: BoardyWorld, code: number) {
  const list = runs(this);
  assert.ok(
    list.every((r) => r.exitCode === code),
    describeRuns(list),
  );
});

Then(
  /^exactly (\d+) concurrent runs? exits? with code (\d+)$/,
  function (this: BoardyWorld, count: string, code: string) {
    const list = runs(this);
    const matching = list.filter((r) => r.exitCode === Number(code));
    assert.equal(matching.length, Number(count), describeRuns(list));
  },
);

Then('the other concurrent runs exit with code {int}', function (this: BoardyWorld, code: number) {
  const list = runs(this);
  const others = list.filter((r) => r.exitCode !== 0);
  assert.ok(
    others.every((r) => r.exitCode === code),
    describeRuns(list),
  );
});

Then(
  'the concurrent runs claimed {int} distinct tasks',
  function (this: BoardyWorld, count: number) {
    const claims = reportedClaims(this);
    assert.equal(claims.size, count, describeRuns(runs(this)));
    assert.equal(new Set(claims.values()).size, count, `claims: ${JSON.stringify([...claims])}`);
  },
);

Then(
  '{string} has exactly the claims reported by the concurrent runs',
  async function (this: BoardyWorld, name: string) {
    const expected = new Map([...reportedClaims(this)].map(([agent, id]) => [id, agent]));
    const { board, text } = await loadBoard(this, name);
    const actual = new Map(
      board.tasks.filter((t) => t.agent !== undefined).map((t) => [t.id, t.agent]),
    );
    assert.deepEqual(
      [...actual].sort(),
      [...expected].sort(),
      `board:\n${text}\nruns:\n${describeRuns(runs(this))}`,
    );
    for (const task of board.tasks) {
      const claimed = expected.has(task.id);
      assert.equal(task.status, claimed ? 'doing' : 'ready', `${task.id} status`);
      assert.equal(task.lease !== undefined, claimed, `${task.id} lease`);
    }
  },
);

Then(
  '{string} has exactly {int} {string} log entries, one per claimed task by its claimant',
  async function (this: BoardyWorld, name: string, count: number, message: string) {
    const { board } = await loadBoard(this, name);
    const entries = board.tasks.flatMap((t) =>
      t.log.filter((e) => e.message === message).map((e) => ({ id: t.id, agent: e.agent })),
    );
    assert.equal(entries.length, count, JSON.stringify(entries));
    for (const task of board.tasks) {
      const own = entries.filter((e) => e.id === task.id);
      if (task.agent === undefined)
        assert.equal(own.length, 0, `${task.id}: ${JSON.stringify(own)}`);
      else assert.deepEqual(own, [{ id: task.id, agent: task.agent }]);
    }
  },
);

Then('{string} has no error diagnostics', async function (this: BoardyWorld, name: string) {
  const { board } = await loadBoard(this, name);
  const now = new Date(this.cliNow ?? Date.now());
  const errors = validate(board, { now }).filter((d) => d.severity === 'error');
  assert.deepEqual(errors, []);
});

When(
  'one process runs {int} {string} mutations on {string} while another parses it at least {int} times',
  // 200 locked, fsync'd mutations take ~3s on an idle machine, so cucumber's 5s default fails
  // under load (concurrent runs, CI). The spec sets no time limit; the assertions are unchanged.
  { timeout: 30_000 },
  async function (
    this: BoardyWorld,
    writes: number,
    _command: string,
    name: string,
    reads: number,
  ) {
    const dir = await this.createTmpDir();
    const board = join(dir, name);
    const doneFile = join(dir, 'writer.done');
    const env = cliEnvironment(this);
    const tsx = ['--import', 'tsx', tornWrite];
    const cwd = resolve(import.meta.dirname, '../../..');
    const writer = startBarrierProcess(
      [...tsx, 'writer', board, String(writes), doneFile],
      cwd,
      env,
    );
    const reader = startBarrierProcess(
      [...tsx, 'reader', board, String(reads), doneFile],
      cwd,
      env,
    );
    await releaseTogether([writer, reader]);
    const [w, r] = await Promise.all([writer.done, reader.done]);
    assert.equal(w.exitCode, 0, `writer failed:\n${w.stderr}`);
    assert.equal(r.exitCode, 0, `reader failed:\n${r.stderr}`);
    tornWriteRuns.set(this, {
      writer: JSON.parse(w.stdout) as WriterReport,
      reader: JSON.parse(r.stdout) as ReaderReport,
    });
  },
);

function tornWriteRun(world: BoardyWorld): TornWriteRun {
  const run = tornWriteRuns.get(world);
  assert.ok(run, 'no writer/reader run: add a "When one process runs ..." step first');
  return run;
}

Then('every mutation exits with code {int}', function (this: BoardyWorld, code: number) {
  const { writer } = tornWriteRun(this);
  assert.equal(code, 0, 'the writer reports failures only');
  assert.deepEqual(writer.failures, []);
});

Then('every read by the reader is BD001-free and error-free', function (this: BoardyWorld) {
  const { reader } = tornWriteRun(this);
  assert.deepEqual(reader.bad, [], `${reader.bad.length} of ${reader.reads} reads were bad`);
});

Then(
  'every read by the reader is a complete version the writer produced, in write order',
  function (this: BoardyWorld) {
    const { writer, reader } = tornWriteRun(this);
    const index = new Map(writer.versions.map((h, i) => [h, i]));
    let last = -1;
    for (const h of reader.sequence) {
      const at = index.get(h);
      assert.ok(at !== undefined, `the reader saw a version the writer never completed: ${h}`);
      assert.ok(at >= last, `the reader saw version ${at} after version ${last}`);
      last = at;
    }
  },
);

Then(
  'the reader saw at least {int} different versions',
  function (this: BoardyWorld, count: number) {
    const { reader } = tornWriteRun(this);
    assert.ok(
      new Set(reader.sequence).size >= count,
      `${reader.reads} reads saw ${new Set(reader.sequence).size} version(s)`,
    );
  },
);

Then(
  '{string} has {int} log entries by {string}',
  async function (this: BoardyWorld, name: string, count: number, agent: string) {
    const { board } = await loadBoard(this, name);
    const entries = board.tasks.flatMap((t) => t.log.filter((e) => e.agent === agent));
    assert.equal(entries.length, count);
    const messages = new Set(entries.map((e) => e.message));
    assert.equal(messages.size, count, 'every write left its own distinct entry');
  },
);

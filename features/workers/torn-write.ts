// Writer and reader processes for the "Readers never see torn writes" scenario. Run with tsx and an
// IPC channel:
//   node --import tsx torn-write.ts writer <board> <iterations> <done-file>
//   node --import tsx torn-write.ts reader <board> <min-reads> <done-file>
// Both send 'ready' and start together when the parent answers { at: <epoch ms> }. Each prints one
// JSON report on stdout when it finishes.
//
// The writer runs real `boardy log` commands in-process (the CLI's argv parsing, transaction, lock
// and atomic write), one after another, and records the hash of every complete version of the
// board: the initial file and the file after each mutation. It is the only mutator, so the file
// it reads back between two of its own commands is exactly what that command wrote.
// The reader parses the board as fast as it can until the writer is done, recording the hash of
// every read and the error diagnostics it found.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { setImmediate as yieldToLoop } from 'node:timers/promises';
import { runCli } from '../../packages/cli/src/program.ts';
import { parse, validate } from '../../packages/core/src/index.ts';

export interface WriterReport {
  /** Hashes of every complete version, in write order (the initial file first). */
  versions: string[];
  failures: { iteration: number; exitCode: number; stderr: string }[];
}

export interface BadRead {
  hash: string;
  length: number;
  codes: string[];
  head: string;
}

export interface ReaderReport {
  reads: number;
  /** Hash of every read, consecutive repeats collapsed. */
  sequence: string[];
  bad: BadRead[];
}

const hash = (text: string): string => createHash('sha256').update(text).digest('hex');

async function barrier(): Promise<void> {
  const send = process.send?.bind(process);
  if (!send) throw new Error('torn-write worker needs an IPC channel');
  const at = await new Promise<number>((resolve) => {
    process.once('message', (message: { at: number }) => resolve(message.at));
    send('ready');
  });
  process.disconnect();
  while (Date.now() < at) {
    // Spin until the shared start time.
  }
}

async function writer(board: string, iterations: number, doneFile: string): Promise<WriterReport> {
  const report: WriterReport = { versions: [hash(readFileSync(board, 'utf8'))], failures: [] };
  await barrier();
  try {
    for (let i = 0; i < iterations; i++) {
      const task = `T-${String((i % 10) + 1).padStart(3, '0')}`;
      let stderr = '';
      const exitCode = await runCli(
        ['node', 'boardy', '--file', board, 'log', task, `write ${i + 1}`, '--agent', 'writer'],
        {
          stdout: { write: () => {} },
          stderr: {
            write: (s: string) => {
              stderr += s;
            },
          },
          env: process.env,
          cwd: dirname(board),
        },
      );
      if (exitCode !== 0) report.failures.push({ iteration: i + 1, exitCode, stderr });
      report.versions.push(hash(readFileSync(board, 'utf8')));
    }
  } finally {
    writeFileSync(doneFile, '');
  }
  return report;
}

async function reader(board: string, minReads: number, doneFile: string): Promise<ReaderReport> {
  const report: ReaderReport = { reads: 0, sequence: [], bad: [] };
  await barrier();
  const now = process.env.BOARDY_NOW ? new Date(process.env.BOARDY_NOW) : new Date();
  while (report.reads < minReads || !existsSync(doneFile)) {
    const text = readFileSync(board, 'utf8');
    report.reads++;
    const h = hash(text);
    if (report.sequence.at(-1) !== h) report.sequence.push(h);
    const codes = validate(parse(text), { now })
      .filter((d) => d.severity === 'error' || d.code === 'BD001')
      .map((d) => d.code);
    if (codes.length > 0) {
      report.bad.push({ hash: h, length: text.length, codes, head: text.slice(0, 80) });
    }
    // Let the done-file check and other I/O breathe without slowing the read loop much.
    if (report.reads % 16 === 0) await yieldToLoop();
  }
  return report;
}

const [mode, board, count, doneFile] = process.argv.slice(2);
if ((mode !== 'writer' && mode !== 'reader') || !board || !count || !doneFile) {
  process.stderr.write('usage: torn-write.ts writer|reader <board> <count> <done-file>\n');
  process.exit(2);
}
const report =
  mode === 'writer'
    ? await writer(board, Number(count), doneFile)
    : await reader(board, Number(count), doneFile);
process.stdout.write(`${JSON.stringify(report)}\n`);

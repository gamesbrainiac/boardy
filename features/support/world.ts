import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { After, setWorldConstructor, World } from '@cucumber/cucumber';
import type { Board, DerivedState, Diagnostic } from '../../packages/core/src/index.ts';

export interface CommandResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export class BoardyWorld extends World {
  tmpDir: string | undefined;
  result: CommandResult | undefined;

  // Board-format / board-validation shared state
  boardText: string | undefined;
  board: Board | undefined;
  diagnostics: Diagnostic[] = [];
  derived: Map<string, DerivedState> | undefined;
  error: Error | undefined;

  // CLI harness state
  cliEnv: Record<string, string> = {};
  cliUnsetEnv: Set<string> = new Set();
  cliNow: string | undefined;
  cliCwd: string | undefined;

  /** Create (once) and return the scenario's temporary directory. */
  async createTmpDir(): Promise<string> {
    this.tmpDir ??= await mkdtemp(join(tmpdir(), 'boardy-'));
    return this.tmpDir;
  }

  /** Write a file relative to the tmp dir, creating parent directories. */
  async writeFile(relativePath: string, content: string): Promise<string> {
    const root = await this.createTmpDir();
    const full = join(root, relativePath);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
    return full;
  }

  /** Run a command (no shell) and capture exit code, stdout and stderr. */
  runCommand(
    command: string,
    args: string[],
    cwd?: string,
    env?: Record<string, string | undefined>,
  ): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { cwd: cwd ?? this.tmpDir, ...(env ? { env } : {}) });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => {
        stdout += chunk;
      });
      child.stderr.on('data', (chunk) => {
        stderr += chunk;
      });
      child.on('error', reject);
      child.on('close', (code) => {
        this.result = { exitCode: code ?? -1, stdout, stderr };
        resolve(this.result);
      });
    });
  }

  async cleanup(): Promise<void> {
    if (this.tmpDir) {
      await rm(this.tmpDir, { recursive: true, force: true });
      this.tmpDir = undefined;
    }
  }
}

setWorldConstructor(BoardyWorld);

After(async function (this: BoardyWorld) {
  await this.cleanup();
});

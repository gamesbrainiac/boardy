#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

/**
 * Runs the CI job steps locally with CI=true. Uses `act` when it is on PATH,
 * otherwise a scripted list derived from .github/workflows/ci.yml.
 * `--dry-run` prints the plan without executing it.
 */

export interface LocalStep {
  name: string;
  command: string;
  args: string[];
}

/** True when `name` resolves on PATH (cross-platform equivalent of `command -v`). */
export function hasCommand(name: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const exts = process.platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD;.BAT').split(';') : [''];
  for (const dir of (env.PATH ?? '').split(delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      if (existsSync(join(dir, name + ext))) return true;
    }
  }
  return false;
}

/** The run steps of the build job in .github/workflows/ci.yml. */
export function scriptedSteps(): LocalStep[] {
  const pnpm = (name: string, ...args: string[]): LocalStep => ({ name, command: 'pnpm', args });
  const noPlugin = '--filter=!boardy-jetbrains';
  return [
    pnpm('install', 'install', '--frozen-lockfile'),
    pnpm('lint', 'exec', 'biome', 'ci', '.'),
    pnpm('typecheck', 'typecheck'),
    pnpm('build', 'exec', 'turbo', 'run', 'build', noPlugin),
    pnpm('test', 'exec', 'turbo', 'run', 'test', noPlugin, '--filter=!@agentboardy/cli'),
    pnpm('test-cli', '--filter', '@agentboardy/cli', 'test', '-t', '^(?!cold start)'),
  ];
}

export function actSteps(): LocalStep[] {
  const args = ['push', '-W', '.github/workflows/ci.yml', '--env', 'CI=true', '-j', 'build'];
  return [{ name: 'act-build', command: 'act', args }];
}

function selectPlan(env: NodeJS.ProcessEnv): { runner: string; steps: LocalStep[] } {
  const injected = env.BOARDY_CI_LOCAL_STEPS;
  if (injected) return { runner: 'injected', steps: JSON.parse(injected) as LocalStep[] };
  if (hasCommand('act', env)) return { runner: 'act', steps: actSteps() };
  return { runner: 'scripted', steps: scriptedSteps() };
}

function main(): void {
  const dryRun = process.argv.includes('--dry-run');
  const { runner, steps } = selectPlan(process.env);
  console.log(`ci:local runner=${runner} CI=true steps=${steps.length}`);

  for (const step of steps) {
    console.log(`\n==> ${step.name}: ${step.command} ${step.args.join(' ')}`);
  }
  if (dryRun) {
    console.log('\ndry run: nothing executed');
    process.exit(0);
  }

  const env = { ...process.env, CI: 'true' };
  const failed: string[] = [];
  for (const step of steps) {
    console.log(`\n==> running ${step.name}`);
    const res = spawnSync(step.command, step.args, {
      stdio: 'inherit',
      env,
      shell: process.platform === 'win32',
    });
    if (res.status !== 0) {
      failed.push(step.name);
      break;
    }
  }

  if (failed.length > 0) {
    console.error(`\nci:local failed at step: ${failed.join(', ')}`);
    process.exit(1);
  }
  console.log('\nci:local passed');
}

main();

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

export function scriptedSteps(jdk: boolean): LocalStep[] {
  const steps: LocalStep[] = [
    { name: 'install', command: 'pnpm', args: ['install', '--frozen-lockfile'] },
    {
      name: 'playwright',
      command: 'pnpm',
      args: [
        '--filter',
        '@boardy/renderer',
        'exec',
        'playwright',
        'install',
        '--with-deps',
        'chromium',
      ],
    },
    { name: 'verify', command: 'pnpm', args: ['verify'] },
  ];
  if (jdk) {
    steps.push(
      { name: 'jetbrains-test', command: 'pnpm', args: ['--filter', 'boardy-jetbrains', 'test'] },
      {
        name: 'jetbrains-verify-plugin',
        command: 'pnpm',
        args: ['--filter', 'boardy-jetbrains', 'verify-plugin'],
      },
    );
  }
  return steps;
}

/** One act run per CI job; the verify matrix is pinned to Linux because act runs containers. */
export function actSteps(jdk: boolean): LocalStep[] {
  const base = ['push', '-W', '.github/workflows/ci.yml', '--env', 'CI=true'];
  const steps: LocalStep[] = [
    {
      name: 'act-verify',
      command: 'act',
      args: [...base, '-j', 'verify', '--matrix', 'os:ubuntu-latest'],
    },
  ];
  if (jdk) {
    steps.push({ name: 'act-jetbrains', command: 'act', args: [...base, '-j', 'jetbrains'] });
  }
  return steps;
}

function selectPlan(env: NodeJS.ProcessEnv): { runner: string; steps: LocalStep[] } {
  const injected = env.BOARDY_CI_LOCAL_STEPS;
  if (injected) return { runner: 'injected', steps: JSON.parse(injected) as LocalStep[] };
  const jdk = hasCommand('javac', env);
  if (hasCommand('act', env)) return { runner: 'act', steps: actSteps(jdk) };
  return { runner: 'scripted', steps: scriptedSteps(jdk) };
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

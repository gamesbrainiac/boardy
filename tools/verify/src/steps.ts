export interface Step {
  name: string;
  command: string;
  args: string[];
}

export function defaultSteps(env: NodeJS.ProcessEnv = process.env): Step[] {
  const pinArgs = ['--import', 'tsx', 'tools/pin-check/src/cli.ts'];
  if (env.BOARDY_OFFLINE === '1') pinArgs.push('--skip-audit');
  return [
    { name: 'lint', command: 'pnpm', args: ['exec', 'biome', 'ci', '.'] },
    { name: 'typecheck', command: 'pnpm', args: ['run', 'typecheck'] },
    { name: 'build', command: 'pnpm', args: ['exec', 'turbo', 'run', 'build'] },
    { name: 'test', command: 'pnpm', args: ['exec', 'turbo', 'run', 'test'] },
    {
      name: 'size',
      command: 'node',
      args: ['--import', 'tsx', 'tools/size-check/src/cli.ts', '--build'],
    },
    { name: 'bdd', command: 'pnpm', args: ['exec', 'turbo', 'run', 'bdd'] },
    { name: 'gherkin', command: 'pnpm', args: ['run', 'gherkin'] },
    {
      name: 'coverage',
      command: 'node',
      args: ['--import', 'tsx', 'tools/verify/src/coverage.ts'],
    },
    { name: 'trace', command: 'pnpm', args: ['run', 'trace', '--results', '--literals'] },
    { name: 'doc-check', command: 'pnpm', args: ['run', 'doc-check'] },
    { name: 'fixture-check', command: 'pnpm', args: ['run', 'fixture-check'] },
    { name: 'pin-check', command: 'node', args: pinArgs },
    {
      name: 'openspec',
      command: 'openspec',
      args: ['validate', '--all', '--strict'],
    },
  ];
}

/** Steps may be injected as JSON via BOARDY_VERIFY_STEPS (used by tests). */
export function resolveSteps(env: NodeJS.ProcessEnv = process.env): Step[] {
  const raw = env.BOARDY_VERIFY_STEPS;
  if (!raw) return defaultSteps(env);
  return JSON.parse(raw) as Step[];
}

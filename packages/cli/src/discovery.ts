import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { usageError } from './errors.js';

export interface DiscoveryInput {
  file?: string | undefined;
  env: Readonly<Record<string, string | undefined>>;
  cwd: string;
}

/** Resolves the board path: --file, then BOARDY_FILE, then the single *.board.md in cwd. */
export function resolveBoardPath({ file, env, cwd }: DiscoveryInput): string {
  if (file) return resolve(cwd, file);
  if (env.BOARDY_FILE) return resolve(cwd, env.BOARDY_FILE);
  const candidates = readdirSync(cwd)
    .filter((name) => name.endsWith('.board.md'))
    .sort();
  if (candidates.length === 1) return resolve(cwd, candidates[0] as string);
  if (candidates.length === 0) {
    throw usageError(
      'no board found: pass --file, set BOARDY_FILE, or run in a directory with one *.board.md',
    );
  }
  throw usageError(
    'ambiguous board: multiple *.board.md files found; pass --file or set BOARDY_FILE',
    candidates,
  );
}

export const AGENT_ID = /^[a-z0-9][a-z0-9_-]*$/;

/** Resolves the agent id: --agent takes precedence over BOARDY_AGENT. */
export function resolveAgent(opts: {
  agent?: string | undefined;
  env: Readonly<Record<string, string | undefined>>;
}): string {
  const agent = opts.agent ?? opts.env.BOARDY_AGENT;
  if (!agent) {
    throw usageError('missing agent identity: pass --agent <id> or set BOARDY_AGENT');
  }
  if (!AGENT_ID.test(agent)) {
    throw usageError(`invalid agent id "${agent}": must match ${AGENT_ID.source}`);
  }
  return agent;
}

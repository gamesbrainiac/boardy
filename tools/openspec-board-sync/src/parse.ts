/** Parser for the OpenSpec task line format (see `openspec/config.yaml`). */

export const MODEL_TIERS = ['haiku', 'sonnet', 'opus'] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

export interface ParsedTask {
  readonly checked: boolean;
  /** `N` of `N.M`. */
  readonly group: number;
  /** `M` of `N.M`. */
  readonly number: number;
  readonly model: ModelTier;
  /** Dependencies as written: `N.M` (local) or `<change>#N.M` (cross-change). Empty for `-`. */
  readonly after: readonly string[];
  readonly description: string;
  readonly verify: string;
}

/** Anything that looks like a numbered task line; a match that then fails the strict shape throws. */
const CANDIDATE = /^- \[([ xX])\] (\d+)\.(\d+)\s+(.*)$/;
const REST = /^\[model:([^\]]*)\]\s+\[after:([^\]]*)\]\s+(.+)$/;
const DEP = /^(?:[a-z0-9][a-z0-9-]*#)?\d+\.\d+$/;

/**
 * Parse one line of a tasks.md. Returns `undefined` for lines that are not numbered task items
 * (headings, follow-up bullets); throws for a numbered task item that breaks the format.
 */
export function parseTaskLine(line: string): ParsedTask | undefined {
  const m = CANDIDATE.exec(line);
  if (!m) return undefined;
  const [, mark, g, n, rest] = m as unknown as [string, string, string, string, string];
  const id = `${g}.${n}`;
  const r = REST.exec(rest);
  if (!r)
    throw new Error(
      `task ${id}: expected "[model:<tier>] [after:<deps or ->] <description>; verify: <how>"`,
    );
  const [, model, after, body] = r as unknown as [string, string, string, string];
  if (!(MODEL_TIERS as readonly string[]).includes(model)) {
    throw new Error(`task ${id}: unknown model tier "${model}"`);
  }
  const at = body.lastIndexOf('; verify:');
  if (at < 0) throw new Error(`task ${id}: missing "; verify: <how>"`);
  const deps = after.trim() === '-' ? [] : after.split(',').map((d) => d.trim());
  for (const d of deps) {
    if (!DEP.test(d)) throw new Error(`task ${id}: invalid dependency "${d}"`);
  }
  return {
    checked: mark !== ' ',
    group: Number(g),
    number: Number(n),
    model: model as ModelTier,
    after: deps,
    description: body.slice(0, at).trim(),
    verify: body.slice(at + '; verify:'.length).trim(),
  };
}

/** All task items of a tasks.md, in file order. */
export function parseTasksFile(text: string): ParsedTask[] {
  const tasks: ParsedTask[] = [];
  for (const line of text.split(/\r?\n/)) {
    const task = parseTaskLine(line);
    if (task) tasks.push(task);
  }
  return tasks;
}

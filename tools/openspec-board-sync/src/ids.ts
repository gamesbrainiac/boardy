/** Stable board ids: `<PREFIX>-<N*100+M>`, with prefixes remembered in `x-prefixes`. */

export function boardId(prefix: string, group: number, number: number): string {
  return `${prefix}-${group * 100 + number}`;
}

/** Initials of the hyphen-separated words, uppercased: `bootstrap-dev-workflow` gives `BDW`. */
export function deriveAbbreviation(change: string): string {
  const letters = change
    .split('-')
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
  return /^[A-Z]/.test(letters) ? letters : `C${letters}`;
}

/** Keep every already-assigned prefix; give new changes a unique abbreviation (`AC`, `AC2`, ...). */
export function assignPrefixes(
  existing: Readonly<Record<string, string>>,
  changes: readonly string[],
): Record<string, string> {
  const result: Record<string, string> = { ...existing };
  const taken = new Set(Object.values(result));
  for (const change of changes) {
    if (result[change] !== undefined) continue;
    const base = deriveAbbreviation(change);
    let candidate = base;
    for (let i = 2; taken.has(candidate); i++) candidate = `${base}${i}`;
    taken.add(candidate);
    result[change] = candidate;
  }
  return result;
}

/** Board id for a dependency as written in `[after:]`; `undefined` when its change has no prefix. */
export function resolveDependency(
  dep: string,
  currentChange: string,
  prefixes: Readonly<Record<string, string>>,
): string | undefined {
  const [change, local] = dep.includes('#')
    ? (dep.split('#') as [string, string])
    : [currentChange, dep];
  const prefix = prefixes[change];
  const [g, n] = local.split('.').map(Number) as [number, number];
  return prefix === undefined ? undefined : boardId(prefix, g, n);
}

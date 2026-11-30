/**
 * Documentation coverage for the diagnostics registry. A code is documented when
 * `docs/diagnostics.md` has a heading exactly `## BDnnn name` for it.
 */

import { DIAGNOSTICS } from '../../../packages/core/src/diagnostics.ts';

/** Headings of the form `## BDnnn name`, as `BDnnn name` strings. */
export function documentedHeadings(markdown: string): Set<string> {
  const out = new Set<string>();
  for (const m of markdown.matchAll(/^## (BD\d{3} \S+)[ \t]*$/gm)) out.add(m[1] as string);
  return out;
}

/** Registry entries (as `BDnnn name`) that have no matching section. */
export function missingCodes(markdown: string): string[] {
  const documented = documentedHeadings(markdown);
  return Object.values(DIAGNOSTICS)
    .map((d) => `${d.code} ${d.name}`)
    .filter((entry) => !documented.has(entry));
}

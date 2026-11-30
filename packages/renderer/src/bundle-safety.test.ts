import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const bundlePath = fileURLToPath(new URL('../dist/boardy-renderer.iife.js', import.meta.url));

/**
 * Forbidden constructs in the shipped IIFE. Each ALLOWLIST entry must be proven safe and
 * justified here; it matches the forbidden pattern's name and a regexp over the source line.
 */
const FORBIDDEN: Record<string, RegExp> = {
  'eval(': /(?<![\w$.])eval\s*\(/,
  'new Function(': /new\s+Function\s*\(/,
  'innerHTML =': /\.innerHTML\s*=(?!=)/,
  'fetch(': /(?<![\w$])fetch\s*\(/,
  XMLHttpRequest: /XMLHttpRequest/,
};

const ALLOWLIST: { pattern: string; line: RegExp; why: string }[] = [
  {
    // Lit's `Template.createElement`: assigns the html`` template's static strings to a detached,
    // inert <template> element (scripts do not run, nothing is fetched until cloned/adopted).
    // The input is the developer-authored literal parts of html`` tags, never user data; all
    // dynamic values go through Lit's attribute/child parts, and task text is rendered as text.
    // It is not an inline-handler or eval path, so it does not violate the CSP.
    pattern: 'innerHTML =',
    line: /createElement\(e,t\)\{let \w+=\w+\.createElement\(`template`\);return \w+\.innerHTML=e,\w+\}/,
    why: 'Lit template preparation on an inert <template>',
  },
];

describe('built IIFE bundle', () => {
  it('exists (run `pnpm build` first)', () => {
    expect(existsSync(bundlePath)).toBe(true);
  });

  it('contains no eval, new Function, innerHTML assignment, fetch or XMLHttpRequest', () => {
    if (!existsSync(bundlePath)) return;
    const hits: string[] = [];
    for (const [i, line] of readFileSync(bundlePath, 'utf8').split('\n').entries()) {
      for (const [name, re] of Object.entries(FORBIDDEN)) {
        if (!re.test(line)) continue;
        if (ALLOWLIST.some((a) => a.pattern === name && a.line.test(line))) continue;
        hits.push(`line ${i + 1}: ${name}: ${line.trim().slice(0, 120)}`);
      }
    }
    expect(hits).toEqual([]);
  });
});

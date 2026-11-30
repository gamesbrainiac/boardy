import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { AstBuilder, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { type GherkinDocument, IdGenerator } from '@cucumber/messages';
import type { GherkinScenario } from './match.ts';

export const UNTAGGED = '(untagged)';

async function findFeatures(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await findFeatures(full)));
    else if (entry.name.endsWith('.feature')) files.push(full);
  }
  return files.sort();
}

/**
 * Extract scenarios from a parsed document. The capability is the first Feature-level tag
 * that is a known capability, else the first Feature-level tag, else `(untagged)`.
 */
export function scenariosOf(
  doc: GherkinDocument,
  file: string,
  knownCapabilities: ReadonlySet<string>,
): GherkinScenario[] {
  const feature = doc.feature;
  if (!feature) return [];
  const tags = feature.tags.map((t) => t.name.replace(/^@/, ''));
  const capability = tags.find((t) => knownCapabilities.has(t)) ?? tags[0] ?? UNTAGGED;
  const out: GherkinScenario[] = [];
  for (const child of feature.children) {
    const scenarios = child.rule ? child.rule.children.map((c) => c.scenario) : [child.scenario];
    for (const sc of scenarios) {
      if (sc) out.push({ capability, name: sc.name.trim(), file, line: sc.location.line });
    }
  }
  return out;
}

export function parseFeature(
  source: string,
  file: string,
  knownCapabilities: ReadonlySet<string>,
): GherkinScenario[] {
  const parser = new Parser(new AstBuilder(IdGenerator.uuid()), new GherkinClassicTokenMatcher());
  return scenariosOf(parser.parse(source), file, knownCapabilities);
}

/** Read every `.feature` file under `<root>/features`. Paths in results are relative to root. */
export async function readGherkin(
  root: string,
  knownCapabilities: ReadonlySet<string>,
): Promise<GherkinScenario[]> {
  const out: GherkinScenario[] = [];
  for (const file of await findFeatures(join(root, 'features'))) {
    const rel = relative(root, file).split('\\').join('/');
    out.push(...parseFeature(await readFile(file, 'utf8'), rel, knownCapabilities));
  }
  return out;
}

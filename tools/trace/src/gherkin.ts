import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { AstBuilder, GherkinClassicTokenMatcher, Parser } from '@cucumber/gherkin';
import { type GherkinDocument, IdGenerator, type Step } from '@cucumber/messages';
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
  const stepText = (steps: readonly Step[]): string[] =>
    steps.flatMap((st) => [
      `${st.keyword}${st.text}`,
      st.docString?.content ?? '',
      ...(st.dataTable?.rows.flatMap((r) => r.cells.map((c) => c.value)) ?? []),
    ]);
  const background = feature.children.flatMap((c) =>
    c.background ? stepText(c.background.steps) : [],
  );
  const flat = feature.children.flatMap((child) => (child.rule ? child.rule.children : [child]));
  const out: GherkinScenario[] = [];
  flat.forEach((child, i) => {
    const sc = child.scenario;
    if (!sc) return;
    const next = flat[i + 1];
    const nextStart = next?.scenario
      ? Math.min(next.scenario.location.line, ...next.scenario.tags.map((t) => t.location.line))
      : Number.POSITIVE_INFINITY;
    const comments = doc.comments
      .filter((c) => c.location.line > sc.location.line && c.location.line < nextStart)
      .map((c) => ({ line: c.location.line, text: c.text }));
    const text = [
      ...background,
      sc.name,
      ...stepText(sc.steps),
      ...sc.examples.flatMap((e) =>
        [e.tableHeader, ...e.tableBody].flatMap((r) => r?.cells.map((c) => c.value) ?? []),
      ),
    ].join('\n');
    out.push({
      capability,
      name: sc.name.trim(),
      file,
      line: sc.location.line,
      text,
      comments,
    });
  });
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

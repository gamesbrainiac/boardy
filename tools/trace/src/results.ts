import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Report } from './match.ts';

export type ResultStatus = 'passed' | 'failed' | 'skipped';

export interface ScenarioResult {
  capability: string;
  name: string;
  status: ResultStatus;
  report: string;
}

export interface NotRun {
  capability: string;
  name: string;
  reason: 'not executed' | 'failed';
}

interface CucumberJsonStep {
  result?: { status?: string };
}
interface CucumberJsonElement {
  type?: string;
  name?: string;
  before?: CucumberJsonStep[];
  after?: CucumberJsonStep[];
  steps?: CucumberJsonStep[];
}
interface CucumberJsonFeature {
  tags?: { name: string }[];
  elements?: CucumberJsonElement[];
}

/** Globs (relative to the repo root) where runners write their Cucumber JSON reports. */
export async function findReports(root: string): Promise<string[]> {
  const out: string[] = [];
  const add = async (dir: string, pick: (name: string) => boolean) => {
    for (const e of await readdir(join(root, dir), {
      withFileTypes: true,
    }).catch(() => [])) {
      if (e.isFile() && pick(e.name)) out.push(join(dir, e.name));
    }
  };
  await add('reports/bdd', (n) => n.endsWith('.json'));
  for (const pkg of await readdir(join(root, 'packages')).catch(() => [])) {
    await add(join('packages', pkg, 'reports'), (n) => /^bdd.*\.json$/.test(n));
  }
  return out.sort();
}

function statusOf(el: CucumberJsonElement): ResultStatus {
  const all = [...(el.before ?? []), ...(el.steps ?? []), ...(el.after ?? [])];
  const statuses = all.map((s) => s.result?.status ?? 'undefined');
  if (statuses.length === 0) return 'skipped';
  if (statuses.every((s) => s === 'passed')) return 'passed';
  return statuses.some((s) => s === 'skipped') &&
    statuses.every((s) => s === 'passed' || s === 'skipped')
    ? 'skipped'
    : 'failed';
}

/** Parse a Cucumber JSON report (cucumber-js, cucumber-jvm and playwright-bdd all emit it). */
export function parseCucumberJson(
  text: string,
  report: string,
  knownCapabilities: ReadonlySet<string>,
): ScenarioResult[] {
  const features = JSON.parse(text) as CucumberJsonFeature[];
  const out: ScenarioResult[] = [];
  for (const feature of features) {
    const tags = (feature.tags ?? []).map((t) => t.name.replace(/^@/, ''));
    const capability = tags.find((t) => knownCapabilities.has(t)) ?? tags[0] ?? '(untagged)';
    for (const el of feature.elements ?? []) {
      if (el.type !== undefined && el.type !== 'scenario') continue;
      out.push({
        capability,
        name: (el.name ?? '').trim(),
        status: statusOf(el),
        report,
      });
    }
  }
  return out;
}

export async function readResults(
  root: string,
  knownCapabilities: ReadonlySet<string>,
): Promise<{ results: ScenarioResult[]; reports: string[] }> {
  const reports = await findReports(root);
  const results: ScenarioResult[] = [];
  for (const file of reports) {
    try {
      results.push(
        ...parseCucumberJson(await readFile(join(root, file), 'utf8'), file, knownCapabilities),
      );
    } catch (error) {
      throw new Error(
        `Cannot parse BDD report ${file}: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  return { results, reports };
}

/** Traced (covered) scenarios that have no passing result in any report. */
export function findNotRun(report: Report, results: ScenarioResult[]): NotRun[] {
  const out: NotRun[] = [];
  for (const c of report.covered) {
    const hits = results.filter((r) => r.capability === c.capability && r.name === c.name);
    if (hits.some((r) => r.status === 'passed')) continue;
    out.push({
      capability: c.capability,
      name: c.name,
      reason: hits.length > 0 ? 'failed' : 'not executed',
    });
  }
  return out;
}

export function formatNotRun(notRun: NotRun[], reports: string[]): string {
  const lines: string[] = [];
  if (reports.length === 0)
    lines.push('No BDD result reports found (expected reports/bdd/*.json).');
  if (notRun.length > 0) {
    lines.push('Scenarios not executed:');
    for (const n of notRun) lines.push(`  ${n.capability} › ${n.name}  (${n.reason})`);
  }
  return lines.join('\n');
}

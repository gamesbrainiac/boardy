import { closestName } from './suggest.ts';

export interface RequirementJson {
  name: string;
  scenarios: { name: string; rawText?: string }[];
}

export interface MainSpecJson {
  id: string;
  requirements: RequirementJson[];
}

export interface ChangeJson {
  id: string;
  deltas: { spec: string; operation: string; requirement: RequirementJson }[];
}

export interface SpecScenario {
  capability: string;
  requirement: string;
  name: string;
  rawText?: string | undefined;
  /** `main` for openspec/specs, otherwise the active change name. */
  origin: string;
}

export interface GherkinScenario {
  capability: string;
  name: string;
  file: string;
  line: number;
  /** Step text, docstrings, tables and Background; excludes comments. */
  text?: string | undefined;
  /** Comments inside the scenario. */
  comments?: { line: number; text: string }[] | undefined;
}

export const MAIN = 'main';

export interface Options {
  strict: boolean;
  change?: string | undefined;
}

export interface Miss {
  capability: string;
  name: string;
  origin: string;
  suggestion?: string | undefined;
}

export interface Orphan {
  capability: string;
  name: string;
  file: string;
  line: number;
  suggestion?: string | undefined;
}

export interface CapabilitySummary {
  capability: string;
  total: number;
  covered: number;
  pending: number;
  untested: number;
  orphans: number;
}

export interface Report {
  ok: boolean;
  covered: { capability: string; name: string; file: string; line: number }[];
  pending: Miss[];
  untested: Miss[];
  orphans: Orphan[];
  summary: CapabilitySummary[];
}

const trim = (s: string) => s.trim();

/**
 * Flatten main specs and active change deltas into the expected scenario set.
 * REMOVED (and MODIFIED) requirements are subtracted from the main specs.
 */
export function collectSpecScenarios(mains: MainSpecJson[], changes: ChangeJson[]): SpecScenario[] {
  const dropped = new Set<string>();
  for (const change of changes) {
    for (const delta of change.deltas) {
      if (delta.operation === 'REMOVED' || delta.operation === 'MODIFIED') {
        dropped.add(`${delta.spec}\u0000${trim(delta.requirement.name)}`);
      }
    }
  }
  const out: SpecScenario[] = [];
  for (const spec of mains) {
    for (const req of spec.requirements) {
      if (dropped.has(`${spec.id}\u0000${trim(req.name)}`)) continue;
      for (const sc of req.scenarios) {
        out.push({
          capability: spec.id,
          requirement: req.name,
          name: trim(sc.name),
          rawText: sc.rawText,
          origin: MAIN,
        });
      }
    }
  }
  for (const change of changes) {
    for (const delta of change.deltas) {
      if (delta.operation !== 'ADDED' && delta.operation !== 'MODIFIED') continue;
      for (const sc of delta.requirement.scenarios) {
        out.push({
          capability: delta.spec,
          requirement: delta.requirement.name,
          name: trim(sc.name),
          rawText: sc.rawText,
          origin: change.id,
        });
      }
    }
  }
  return out;
}

const key = (capability: string, name: string) => `${capability}\u0000${trim(name)}`;

/** Join spec scenarios to Gherkin scenarios and classify the result. */
export function match(specs: SpecScenario[], gherkin: GherkinScenario[], options: Options): Report {
  const specKeys = new Set(specs.map((s) => key(s.capability, s.name)));

  const namesIn = (capability: string, from: { capability: string; name: string }[]) =>
    from.filter((x) => x.capability === capability).map((x) => x.name);

  const covered: Report['covered'] = [];
  const pending: Miss[] = [];
  const untested: Miss[] = [];
  const inScope = (s: SpecScenario) =>
    s.origin === MAIN || options.change === undefined || s.origin === options.change;

  for (const spec of specs.filter(inScope)) {
    const hit = gherkin.find((g) => key(g.capability, g.name) === key(spec.capability, spec.name));
    if (hit) {
      covered.push({
        capability: spec.capability,
        name: spec.name,
        file: hit.file,
        line: hit.line,
      });
      continue;
    }
    const miss: Miss = {
      capability: spec.capability,
      name: spec.name,
      origin: spec.origin,
      suggestion: closestName(spec.name, namesIn(spec.capability, gherkin)),
    };
    const isStrict = spec.origin === MAIN || options.strict;
    (isStrict ? untested : pending).push(miss);
  }

  const orphans: Orphan[] = gherkin
    .filter((g) => !specKeys.has(key(g.capability, g.name)))
    .map((g) => ({
      capability: g.capability,
      name: g.name,
      file: g.file,
      line: g.line,
      suggestion: closestName(g.name, namesIn(g.capability, specs)),
    }));

  const caps = new Set<string>([
    ...specs.filter(inScope).map((s) => s.capability),
    ...orphans.map((o) => o.capability),
  ]);
  const summary = [...caps].sort().map((capability) => {
    const c = covered.filter((x) => x.capability === capability).length;
    const p = pending.filter((x) => x.capability === capability).length;
    const u = untested.filter((x) => x.capability === capability).length;
    return {
      capability,
      total: c + p + u,
      covered: c,
      pending: p,
      untested: u,
      orphans: orphans.filter((x) => x.capability === capability).length,
    };
  });

  return {
    ok: untested.length === 0 && orphans.length === 0,
    covered,
    pending,
    untested,
    orphans,
    summary,
  };
}

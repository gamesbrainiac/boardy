import type { GherkinScenario, SpecScenario } from './match.ts';

export type LiteralClass = 'backtick' | 'quoted' | 'task' | 'bd' | 'timestamp' | 'hex';

export interface Literal {
  value: string;
  classes: LiteralClass[];
}

const CLASSES: [LiteralClass, RegExp][] = [
  ['backtick', /`([^`]+)`/g],
  ['quoted', /"([^"]+)"/g],
  ['task', /\b[A-Z][A-Za-z0-9]*-\d+\b/g],
  ['bd', /\bBD\d{3}\b/g],
  ['timestamp', /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g],
  ['hex', /#[0-9a-fA-F]{3,8}\b/g],
];
const DRIFT_CLASSES: LiteralClass[] = ['task', 'bd', 'hex'];

/** Literal tokens of a step text. Backtick spans are returned without the backticks. */
export function extractLiterals(text: string): Literal[] {
  const byValue = new Map<string, Set<LiteralClass>>();
  for (const [cls, re] of CLASSES) {
    for (const m of text.matchAll(re)) {
      const value = (m[1] ?? m[0]).trim();
      if (value === '') continue;
      byValue.set(value, (byValue.get(value) ?? new Set()).add(cls));
    }
  }
  return [...byValue].map(([value, classes]) => ({
    value,
    classes: [...classes],
  }));
}

/** Only GIVEN/WHEN/THEN/AND lines of a spec scenario's raw text. */
export function specStepText(rawText: string): string {
  return rawText
    .split('\n')
    .map((l) => /^\s*[-*]\s*\*\*(?:GIVEN|WHEN|THEN|AND)\*\*\s*(.*)$/.exec(l)?.[1])
    .filter((s): s is string => s !== undefined)
    .join('\n');
}

export type Waiver = { literal: string; reason: string };

/** Undefined for a non-waiver comment, an error for a malformed waiver. */
export function parseWaiver(comment: string): Waiver | { error: string } | undefined {
  const m = /^\s*#\s*literal-waiver:\s*(.*?)\s*$/.exec(comment);
  if (!m) return undefined;
  const body = m[1] ?? '';
  const sep = body.indexOf(' — ');
  if (sep < 0) return { error: `missing " — <reason>": ${comment.trim()}` };
  const literal = body.slice(0, sep).trim();
  const reason = body.slice(sep + 3).trim();
  if (literal === '') return { error: `missing literal: ${comment.trim()}` };
  if (reason.length < 10) return { error: `reason shorter than 10 characters: ${comment.trim()}` };
  return { literal, reason };
}

/** Same-class (task id, BD code, hex colour) literals in the Gherkin text that the spec lacks. */
export function driftOf(gherkinText: string, spec: Literal[]): string[] {
  const known = new Set(spec.map((l) => l.value));
  const found: { index: number; value: string }[] = [];
  const seen = new Set<string>();
  for (const [cls, re] of CLASSES) {
    if (!DRIFT_CLASSES.includes(cls)) continue;
    for (const m of gherkinText.matchAll(re)) {
      if (known.has(m[0]) || seen.has(m[0])) continue;
      seen.add(m[0]);
      found.push({ index: m.index ?? 0, value: m[0] });
    }
  }
  return found.sort((a, b) => a.index - b.index).map((f) => f.value);
}

export interface LiteralMiss {
  capability: string;
  scenario: string;
  literal: string;
}
export interface LiteralDrift extends LiteralMiss {
  file: string;
  line: number;
}
export interface LiteralWaiver extends LiteralMiss {
  reason: string;
}
export interface MalformedWaiver {
  capability: string;
  scenario: string;
  file: string;
  line: number;
  error: string;
}
export interface LiteralSummary {
  capability: string;
  misses: number;
  drifts: number;
  waivers: number;
}
export interface LiteralReport {
  ok: boolean;
  misses: LiteralMiss[];
  drifts: LiteralDrift[];
  waivers: LiteralWaiver[];
  malformed: MalformedWaiver[];
  summary: LiteralSummary[];
}

/** Compare the literals of each spec scenario with its matched Gherkin scenario. */
export function checkLiterals(specs: SpecScenario[], gherkin: GherkinScenario[]): LiteralReport {
  const misses: LiteralMiss[] = [];
  const drifts: LiteralDrift[] = [];
  const waivers: LiteralWaiver[] = [];
  const malformed: MalformedWaiver[] = [];
  const caps = new Set<string>();

  for (const g of gherkin) {
    for (const c of g.comments ?? []) {
      const w = parseWaiver(c.text);
      if (w && 'error' in w) {
        caps.add(g.capability);
        malformed.push({
          capability: g.capability,
          scenario: g.name,
          file: g.file,
          line: c.line,
          error: w.error,
        });
      }
    }
  }

  for (const spec of specs) {
    const g = gherkin.find((x) => x.capability === spec.capability && x.name === spec.name);
    if (!g || g.text === undefined || spec.rawText === undefined) continue;
    caps.add(spec.capability);
    const lits = extractLiterals(specStepText(spec.rawText));
    const mine = (g.comments ?? []).flatMap((c) => {
      const w = parseWaiver(c.text);
      return w && !('error' in w) ? [w] : [];
    });
    const base = { capability: spec.capability, scenario: spec.name };
    for (const w of mine) waivers.push({ ...base, literal: w.literal, reason: w.reason });
    for (const l of lits) {
      if (g.text.includes(l.value) || mine.some((w) => w.literal === l.value)) continue;
      misses.push({ ...base, literal: l.value });
    }
    for (const literal of driftOf(g.text, lits)) {
      drifts.push({ ...base, literal, file: g.file, line: g.line });
    }
  }

  const summary = [...caps].sort().map((capability) => ({
    capability,
    misses: misses.filter((x) => x.capability === capability).length,
    drifts: drifts.filter((x) => x.capability === capability).length,
    waivers: waivers.filter((x) => x.capability === capability).length,
  }));
  return {
    ok: misses.length === 0 && malformed.length === 0,
    misses,
    drifts,
    waivers,
    malformed,
    summary,
  };
}

export function formatLiterals(report: LiteralReport): string {
  const lines: string[] = [];
  if (report.misses.length > 0) {
    lines.push('Missing literals:');
    for (const m of report.misses) lines.push(`  ${m.capability} › ${m.scenario}: ${m.literal}`);
  }
  if (report.malformed.length > 0) {
    lines.push('Malformed literal waivers:');
    for (const m of report.malformed) {
      lines.push(`  ${m.file}:${m.line}  ${m.capability} › ${m.scenario}: ${m.error}`);
    }
  }
  if (report.drifts.length > 0) {
    lines.push('Literal drift (warning):');
    for (const d of report.drifts) {
      lines.push(`  ${d.file}:${d.line}  ${d.capability} › ${d.scenario}: ${d.literal}`);
    }
  }
  if (report.waivers.length > 0) {
    lines.push('Literal waivers:');
    for (const w of report.waivers) {
      lines.push(`  ${w.capability} › ${w.scenario}: ${w.literal} — ${w.reason}`);
    }
  }
  lines.push('Literals by capability:');
  for (const s of report.summary) {
    lines.push(`  ${s.capability}: ${s.misses} misses, ${s.drifts} drifts, ${s.waivers} waivers`);
  }
  if (report.summary.length === 0) lines.push('  (none)');
  lines.push(report.ok ? 'Literals OK' : 'Literals FAILED');
  return lines.join('\n');
}

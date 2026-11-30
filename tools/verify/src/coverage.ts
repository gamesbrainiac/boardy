import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export type Metric = 'lines' | 'branches';

export const THRESHOLDS: Record<string, Partial<Record<Metric, number>>> = {
  core: { lines: 90, branches: 85 },
  cli: { lines: 90, branches: 85 },
  renderer: { lines: 80 },
};

interface Totals {
  lines: Map<string, number>;
  branches: Map<string, number>;
}

const SOURCE = /\.(ts|tsx|js|mjs)$/;
const TEST = /\.(test|spec)\.|\.d\.ts$/;

function hasSource(dir: string): boolean {
  if (!existsSync(dir)) return false;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (hasSource(full)) return true;
    } else if (SOURCE.test(name) && !TEST.test(name)) return true;
  }
  return false;
}

/**
 * Merge lcov files. The first text is primary: for files it knows, its lines and branches define the
 * denominator and later reports can only raise hit counts of keys it already has (V8 and Vitest
 * disagree on branch granularity). Files absent from the primary report are taken as-is.
 */
export function mergeLcov(texts: string[], pkgDir = ''): Totals {
  const t: Totals = { lines: new Map(), branches: new Map() };
  const primaryFiles = new Set<string>();
  texts.forEach((text, idx) => {
    let file = '';
    let skip = false;
    for (const row of text.split('\n')) {
      if (row.startsWith('SF:')) {
        file = normalize(row.slice(3), pkgDir);
        if (idx === 0) primaryFiles.add(file);
        skip = idx > 0 && primaryFiles.has(file);
      } else if (row.startsWith('DA:')) {
        const [n, hits] = row.slice(3).split(',');
        add(t.lines, `${file}:${n}`, Number(hits), skip);
      } else if (row.startsWith('BRDA:')) {
        const p = row.slice(5).split(',');
        add(t.branches, `${file}:${p[0]}:${p[1]}:${p[2]}`, p[3] === '-' ? 0 : Number(p[3]), skip);
      }
    }
  });
  return t;
}

function add(m: Map<string, number>, key: string, hits: number, onlyExisting: boolean): void {
  if (onlyExisting && !m.has(key)) return;
  m.set(key, Math.max(m.get(key) ?? 0, hits));
}

function normalize(sf: string, pkgDir: string): string {
  const rel = sf.replace(/\\/g, '/');
  return rel.startsWith(`${pkgDir}/`) ? rel.slice(pkgDir.length + 1) : rel;
}

function pct(m: Map<string, number>): number {
  if (m.size === 0) return 100;
  let hit = 0;
  for (const v of m.values()) if (v > 0) hit++;
  return (hit / m.size) * 100;
}

/** Optionally turn raw Cucumber V8 coverage (NODE_V8_COVERAGE dir) into lcov per package. */
function reportCucumber(root: string, pkg: string): void {
  const raw = join(root, '.coverage', 'v8');
  if (!existsSync(raw)) return;
  spawnSync(
    'pnpm',
    [
      'exec',
      'c8',
      'report',
      '--temp-directory',
      raw,
      '--reporter',
      'lcov',
      '--report-dir',
      join(root, '.coverage', 'lcov', pkg),
      '--include',
      `packages/${pkg}/src/**`,
      '--exclude',
      '**/*.test.ts',
    ],
    { cwd: root, stdio: 'ignore' },
  );
}

/** Returns failure messages, one per package metric below its threshold. */
export function checkCoverage(root: string): string[] {
  const failures: string[] = [];
  for (const [pkg, limits] of Object.entries(THRESHOLDS)) {
    const dir = join(root, 'packages', pkg);
    if (!hasSource(join(dir, 'src'))) continue;
    reportCucumber(root, pkg);
    const texts = [
      join(dir, 'coverage', 'lcov.info'),
      join(root, '.coverage', 'lcov', pkg, 'lcov.info'),
    ]
      .filter((f) => existsSync(f))
      .map((f) => readFileSync(f, 'utf8'));
    if (texts.length === 0) {
      failures.push(`packages/${pkg}: no coverage data found (run the test step first)`);
      continue;
    }
    const merged = mergeLcov(texts, `packages/${pkg}`);
    for (const metric of Object.keys(limits) as Metric[]) {
      const actual = pct(merged[metric]);
      const min = limits[metric] as number;
      if (actual < min) {
        failures.push(
          `packages/${pkg}: ${metric} coverage ${actual.toFixed(1)}% is below threshold ${min}%`,
        );
      }
    }
  }
  return failures;
}

if (import.meta.main) {
  const i = process.argv.indexOf('--root');
  const root = resolve(i >= 0 ? (process.argv[i + 1] ?? '.') : '.');
  const failures = checkCoverage(root);
  for (const f of failures) console.error(f);
  if (failures.length > 0) process.exit(1);
  console.log('coverage thresholds met');
}

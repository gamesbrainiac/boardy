#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readGherkin } from './gherkin.ts';
import { checkLiterals, formatLiterals } from './literals.ts';
import { collectSpecScenarios, match } from './match.ts';
import { readOpenspec } from './openspec.ts';
import { formatReport } from './report.ts';
import { findNotRun, formatNotRun, readResults } from './results.ts';

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      strict: { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
      change: { type: 'string' },
      results: { type: 'boolean', default: false },
      literals: { type: 'string' },
    },
    args: process.argv.slice(2).map((a) => (a === '--literals' ? '--literals=enforce' : a)),
  });
  if (values.literals !== undefined && !['enforce', 'report'].includes(values.literals)) {
    throw new Error(`Invalid --literals value: ${values.literals}`);
  }
  const root = process.cwd();
  const { mains, changes } = await readOpenspec(root);
  if (values.change !== undefined && !changes.some((c) => c.id === values.change)) {
    throw new Error(`Unknown active change: ${values.change}`);
  }
  const specs = collectSpecScenarios(mains, changes);
  const gherkin = await readGherkin(root, new Set(specs.map((s) => s.capability)));
  const report = match(specs, gherkin, {
    strict: values.strict,
    change: values.change,
  });
  let notRun: ReturnType<typeof findNotRun> = [];
  let reports: string[] = [];
  if (values.results) {
    const read = await readResults(root, new Set(specs.map((s) => s.capability)));
    reports = read.reports;
    notRun = findNotRun(report, read.results);
  }
  const literals = values.literals === undefined ? undefined : checkLiterals(specs, gherkin);
  const literalsOk = literals === undefined || values.literals === 'report' || literals.ok;
  const resultsOk = !values.results || (reports.length > 0 && notRun.length === 0);
  if (values.json) {
    const out = values.results ? { ...report, notRun, reports } : report;
    console.log(JSON.stringify(literals ? { ...out, literals } : out, null, 2));
  } else {
    console.log(formatReport(report));
    if (literals) console.log(formatLiterals(literals));
    if (values.results) {
      const text = formatNotRun(notRun, reports);
      console.log(text === '' ? `All traced scenarios passed (${reports.length} reports)` : text);
    }
  }
  return report.ok && resultsOk && literalsOk ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);

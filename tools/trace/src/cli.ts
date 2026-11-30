#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readGherkin } from './gherkin.ts';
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
    },
  });
  const root = process.cwd();
  const { mains, changes } = await readOpenspec(root);
  if (values.change !== undefined && !changes.some((c) => c.id === values.change)) {
    throw new Error(`Unknown active change: ${values.change}`);
  }
  const specs = collectSpecScenarios(mains, changes);
  const gherkin = await readGherkin(root, new Set(specs.map((s) => s.capability)));
  const report = match(specs, gherkin, { strict: values.strict, change: values.change });
  let notRun: ReturnType<typeof findNotRun> = [];
  let reports: string[] = [];
  if (values.results) {
    const read = await readResults(root, new Set(specs.map((s) => s.capability)));
    reports = read.reports;
    notRun = findNotRun(report, read.results);
  }
  const resultsOk = !values.results || (reports.length > 0 && notRun.length === 0);
  if (values.json) {
    console.log(JSON.stringify(values.results ? { ...report, notRun, reports } : report, null, 2));
  } else {
    console.log(formatReport(report));
    if (values.results) {
      const text = formatNotRun(notRun, reports);
      console.log(text === '' ? `All traced scenarios passed (${reports.length} reports)` : text);
    }
  }
  return report.ok && resultsOk ? 0 : 1;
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

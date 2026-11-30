import type { Report } from './match.ts';

const MAX_PENDING_LISTED = 10;

export function formatReport(report: Report): string {
  const lines: string[] = [];
  const origin = (o: string) => (o === 'main' ? '' : ` (change ${o})`);
  if (report.untested.length > 0) {
    lines.push('Untested spec scenarios:');
    for (const m of report.untested) {
      const hint = m.suggestion ? `  (closest Gherkin name: "${m.suggestion}")` : '';
      lines.push(`  ${m.capability} › ${m.name}${origin(m.origin)}${hint}`);
    }
  }
  if (report.orphans.length > 0) {
    lines.push('Orphaned Gherkin scenarios:');
    for (const o of report.orphans) {
      const hint = o.suggestion ? `  (closest spec name: "${o.suggestion}")` : '';
      lines.push(`  ${o.file}:${o.line}  ${o.capability} › ${o.name}${hint}`);
    }
  }
  if (report.pending.length > 0) {
    lines.push('Pending spec scenarios (active changes):');
    const shown = report.pending.slice(0, MAX_PENDING_LISTED);
    for (const m of shown) {
      lines.push(`  ${m.capability} › ${m.name}${origin(m.origin)}`);
    }
    if (report.pending.length > shown.length) {
      lines.push(`  ... and ${report.pending.length - shown.length} more (use --json for all)`);
    }
  }
  lines.push('Coverage by capability:');
  if (report.summary.length === 0) lines.push('  (no spec scenarios found)');
  for (const s of report.summary) {
    lines.push(
      `  ${s.capability}: ${s.covered}/${s.total} covered, ${s.pending} pending, ` +
        `${s.untested} untested, ${s.orphans} orphans`,
    );
  }
  lines.push(report.ok ? 'Traceability OK' : 'Traceability FAILED');
  return lines.join('\n');
}

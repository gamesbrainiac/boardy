export interface AllowlistEntry {
  id: string;
  reason: string;
  expires: string;
}

export interface Advisory {
  ids: string[];
  module: string;
  severity: string;
  title: string;
}

const BLOCKING = new Set(['high', 'critical']);

/** Extract advisories from `pnpm audit --json` output (npm v6-style `advisories` map). */
export function parseAdvisories(json: unknown): Advisory[] {
  const advisories = (json as { advisories?: Record<string, unknown> } | null)?.advisories ?? {};
  return Object.entries(advisories).map(([key, raw]) => {
    const a = raw as Record<string, unknown>;
    const ids = [key, a.id, a.github_advisory_id, ...(Array.isArray(a.cves) ? a.cves : [])]
      .filter((v) => v !== undefined && v !== null)
      .map(String);
    return {
      ids,
      module: String(a.module_name ?? 'unknown'),
      severity: String(a.severity ?? 'unknown'),
      title: String(a.title ?? ''),
    };
  });
}

/** An entry suppresses only while `expires` (YYYY-MM-DD or ISO) is in the future. */
export function isActive(entry: AllowlistEntry, now: Date): boolean {
  const expires = Date.parse(entry.expires);
  return Number.isFinite(expires) && expires > now.getTime();
}

export interface AuditEvaluation {
  failures: string[];
  expired: string[];
}

/** Return high/critical advisories not suppressed by an active allowlist entry. */
export function evaluateAudit(
  json: unknown,
  allowlist: AllowlistEntry[],
  now: Date = new Date(),
): AuditEvaluation {
  const active = new Set(allowlist.filter((e) => isActive(e, now)).map((e) => e.id));
  const expired = new Set(allowlist.filter((e) => !isActive(e, now)).map((e) => e.id));
  const failures: string[] = [];
  const expiredHits: string[] = [];
  for (const advisory of parseAdvisories(json)) {
    if (!BLOCKING.has(advisory.severity)) continue;
    if (advisory.ids.some((id) => active.has(id))) continue;
    const label = `${advisory.module}: ${advisory.title} [${advisory.severity}] (${advisory.ids.join(', ')})`;
    failures.push(label);
    if (advisory.ids.some((id) => expired.has(id))) expiredHits.push(label);
  }
  return { failures, expired: expiredHits };
}

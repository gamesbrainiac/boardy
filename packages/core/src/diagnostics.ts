/**
 * The diagnostics registry: every code Boardy can emit is defined here exactly once.
 * Codes are stable and never reused for a different meaning. BD001-BD099 are errors and
 * BD100-BD199 are warnings. Tooling (the docs check) walks `DIAGNOSTICS`, so a code
 * cannot be emitted without being registered.
 */

export type Severity = 'error' | 'warning';

/** A diagnostic reported by parse/validate (shape per the board-validation spec). */
export interface Diagnostic {
  /** Stable code, `BDnnn`. */
  code: string;
  /** Stable kebab-case name, e.g. `missing-frontmatter`. */
  name: string;
  severity: Severity;
  /** Human-readable message, rendered from the registry template. */
  message: string;
  /** 1-based line. */
  line: number;
  /** 1-based column (UTF-16 code units). */
  column: number;
}

/** A registry entry. `message` may contain `{param}` placeholders. */
export interface DiagnosticDefinition {
  readonly code: string;
  readonly name: string;
  readonly severity: Severity;
  readonly message: string;
}

export const DIAGNOSTICS = {
  BD001: {
    code: 'BD001',
    name: 'missing-frontmatter',
    severity: 'error',
    message:
      'Missing frontmatter: {detail}. A board must start with a "---" line, YAML containing `boardy: 1`, and a closing "---" line.',
  },
  BD002: {
    code: 'BD002',
    name: 'unsupported-version',
    severity: 'error',
    message: 'Unsupported board format version: {found}. The supported major version is 1.',
  },
  BD003: {
    code: 'BD003',
    name: 'invalid-frontmatter',
    severity: 'error',
    message: 'Invalid frontmatter: {detail}.',
  },
  BD010: {
    code: 'BD010',
    name: 'invalid-column-kind',
    severity: 'error',
    message:
      'Column "{id}" has invalid kind {found}. Use one of backlog, ready, active, review, done, cancelled.',
  },
  BD011: {
    code: 'BD011',
    name: 'invalid-column-id',
    severity: 'error',
    message: 'Invalid column id: {found}. Column ids must match [a-z][a-z0-9-]*.',
  },
  BD012: {
    code: 'BD012',
    name: 'duplicate-column-id',
    severity: 'error',
    message: 'Duplicate column id "{id}". Column ids must be unique.',
  },
  BD013: {
    code: 'BD013',
    name: 'invalid-agent-id',
    severity: 'error',
    message: 'Invalid agent id: {found}. Agent ids must match [a-z0-9][a-z0-9_-]*.',
  },
  BD020: {
    code: 'BD020',
    name: 'missing-status',
    severity: 'error',
    message:
      'Task {id} has no `status` field. Add a `status: <column id>` line to its field block.',
  },
  BD021: {
    code: 'BD021',
    name: 'unknown-status',
    severity: 'error',
    message: 'Task {id} has unknown status "{found}". Valid column ids: {valid}.',
  },
  BD030: {
    code: 'BD030',
    name: 'duplicate-id',
    severity: 'error',
    message: 'Duplicate task ID {id}; first defined on line {first}. Task IDs must be unique.',
  },
  BD031: {
    code: 'BD031',
    name: 'unknown-dependency',
    severity: 'error',
    message: 'Task {id} depends on {found}, which does not exist.',
  },
  BD032: {
    code: 'BD032',
    name: 'dependency-cycle',
    severity: 'error',
    message: 'Dependency cycle: {path}. Remove one of the `depends` entries to break it.',
  },
  BD040: {
    code: 'BD040',
    name: 'invalid-timestamp',
    severity: 'error',
    message:
      'Invalid `{key}` timestamp: {found}. Use an ISO-8601 UTC timestamp, e.g. 2026-11-30T21:04:00Z.',
  },
  BD041: {
    code: 'BD041',
    name: 'invalid-priority',
    severity: 'error',
    message: 'Invalid priority: {found}. Valid priorities: low, medium, high, urgent.',
  },
  BD042: {
    code: 'BD042',
    name: 'malformed-field',
    severity: 'error',
    message:
      'Malformed field line "{text}"{hint}. Field lines look like `key: value` with a lowercase key.',
  },
  BD043: {
    code: 'BD043',
    name: 'invalid-duration',
    severity: 'error',
    message:
      'Invalid lease duration: {found}. Use a positive whole number followed by "m" or "h", e.g. 30m or 2h.',
  },
  BD044: {
    code: 'BD044',
    name: 'invalid-token-count',
    severity: 'error',
    message:
      'Invalid token count for agent {id}: {found}. Use a non-negative whole number up to 9007199254740991.',
  },
  BD101: {
    code: 'BD101',
    name: 'unknown-key',
    severity: 'warning',
    message:
      'Unknown frontmatter key "{key}". Prefix extension keys with "x-" to keep them without a warning.',
  },
  BD102: {
    code: 'BD102',
    name: 'heading-not-task',
    severity: 'warning',
    message:
      'Level-3 heading "{text}" has no task ID, so it is not a task. Use "### <ID> <title>" for tasks.',
  },
  BD103: {
    code: 'BD103',
    name: 'malformed-log-entry',
    severity: 'warning',
    message:
      'Malformed log entry "{text}". Use "- <ISO-8601 UTC timestamp> <agent-id>: <message>", e.g. "- 2026-11-30T21:04:00Z backend-1: claimed".',
  },
  BD110: {
    code: 'BD110',
    name: 'unknown-agent',
    severity: 'warning',
    message: 'Task {id} has agent "{found}", which is not in the `agents` registry.',
  },
  BD111: {
    code: 'BD111',
    name: 'wip-exceeded',
    severity: 'warning',
    message: 'Column "{id}" has {count} tasks, exceeding its wip limit of {wip}.',
  },
  BD112: {
    code: 'BD112',
    name: 'active-unassigned',
    severity: 'warning',
    message: 'Task {id} is in an active column but has no `agent`.',
  },
  BD113: {
    code: 'BD113',
    name: 'orphan-lease',
    severity: 'warning',
    message: 'Task {id} has a `lease` but no `agent`.',
  },
  BD114: {
    code: 'BD114',
    name: 'cancelled-dependency',
    severity: 'warning',
    message: 'Task {id} depends on {found}, which is cancelled.',
  },
} as const satisfies Record<string, DiagnosticDefinition>;

export type DiagnosticCode = keyof typeof DIAGNOSTICS;

/** A 1-based source position. */
export interface Position {
  line: number;
  column: number;
}

/** Render a `{param}` template; unknown placeholders are left as-is. */
export function formatMessage(template: string, params: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => params[key] ?? whole);
}

/** Build a diagnostic for a registered code at a 1-based position. */
export function createDiagnostic(
  code: DiagnosticCode,
  at: Position,
  params: Readonly<Record<string, string>> = {},
): Diagnostic {
  const def: DiagnosticDefinition = DIAGNOSTICS[code];
  return {
    code: def.code,
    name: def.name,
    severity: def.severity,
    message: formatMessage(def.message, params),
    line: at.line,
    column: at.column,
  };
}

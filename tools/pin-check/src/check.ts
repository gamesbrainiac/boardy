import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const EXACT = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
const SHA_ACTION = /^[\w.-]+\/[\w.-]+(\/[\w./-]+)?@[0-9a-f]{40}$/;
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const SKIP_DIRS = new Set(['node_modules', '.git']);

export function isExactVersion(spec: string): boolean {
  return spec === 'workspace:*' || EXACT.test(spec);
}

export function isPinnedUses(value: string): boolean {
  if (value.startsWith('./') || value.startsWith('docker://')) return true;
  return SHA_ACTION.test(value);
}

/** Package manifests git would track (respects .gitignore); null outside a git work tree. */
function gitPackageJsons(root: string): string[] | null {
  try {
    const inside = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: root,
      encoding: 'utf8',
    }).trim();
    if (resolve(inside) !== resolve(root)) return null;
    const out = execFileSync(
      'git',
      [
        'ls-files',
        '--cached',
        '--others',
        '--exclude-standard',
        '--',
        'package.json',
        '**/package.json',
      ],
      { cwd: root, encoding: 'utf8' },
    );
    return out
      .split('\n')
      .filter(Boolean)
      .map((f) => join(root, f))
      .filter((f) => existsSync(f));
  } catch {
    return null;
  }
}

function findPackageJsons(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) findPackageJsons(full, out);
    else if (name === 'package.json') out.push(full);
  }
  return out;
}

export function checkPackageVersions(root: string): string[] {
  const offenders: string[] = [];
  for (const file of gitPackageJsons(root) ?? findPackageJsons(root)) {
    const rel = relative(root, file);
    let pkg: Record<string, unknown>;
    try {
      pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    } catch {
      offenders.push(`${rel}: invalid JSON`);
      continue;
    }
    for (const field of DEP_FIELDS) {
      const deps = pkg[field] as Record<string, string> | undefined;
      for (const [name, spec] of Object.entries(deps ?? {})) {
        if (!isExactVersion(String(spec))) {
          offenders.push(`${rel}: ${field} ${name}@${spec} is not an exact version`);
        }
      }
    }
  }
  return offenders;
}

export function checkWorkflows(root: string): string[] {
  const dir = join(root, '.github', 'workflows');
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.yml'));
  } catch {
    return [];
  }
  const offenders: string[] = [];
  for (const name of files) {
    const lines = readFileSync(join(dir, name), 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      const m = /^\s*(?:-\s+)?uses:\s*(.*)$/.exec(line);
      if (!m) return;
      const value = (m[1] ?? '')
        .replace(/\s+#.*$/, '')
        .trim()
        .replace(/^['"]|['"]$/g, '');
      if (!isPinnedUses(value)) {
        offenders.push(
          `.github/workflows/${name}:${i + 1}: action ${value} is not pinned to a 40-character SHA`,
        );
      }
    });
  }
  return offenders;
}

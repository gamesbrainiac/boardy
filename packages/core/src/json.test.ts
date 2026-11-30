import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { toJSON } from './json.js';

const root = resolve(import.meta.dirname, '..');
const corpusDir = resolve(root, 'corpus');
const NOW = new Date('2026-11-30T22:00:00Z');
const UPDATE = process.argv.includes('--update') || process.env.BOARDY_UPDATE_GOLDEN === '1';

const names = readdirSync(corpusDir)
  .filter((n) => n.endsWith('.board.md'))
  .map((n) => n.replace(/\.board\.md$/, ''))
  .sort();

const schema = JSON.parse(
  readFileSync(resolve(root, 'schema/board.schema.json'), 'utf8'),
) as object;
const validateModel = new Ajv2020({ strict: true, allErrors: true }).compile(schema);

function model(text: string, now?: Date) {
  return toJSON(parse(text), now ? { now } : {});
}

describe('corpus goldens', () => {
  for (const name of names) {
    it(`${name} matches ${name}.model.json`, () => {
      const text = readFileSync(resolve(corpusDir, `${name}.board.md`), 'utf8');
      const actual = `${JSON.stringify(model(text, NOW), null, 2)}\n`;
      const goldenPath = resolve(corpusDir, `${name}.model.json`);
      if (UPDATE) writeFileSync(goldenPath, actual);
      expect(actual).toBe(readFileSync(goldenPath, 'utf8'));
    });

    it(`${name} validates against the schema, with and without now`, () => {
      const text = readFileSync(resolve(corpusDir, `${name}.board.md`), 'utf8');
      for (const m of [model(text, NOW), model(text)]) {
        expect(
          validateModel(JSON.parse(JSON.stringify(m))),
          JSON.stringify(validateModel.errors),
        ).toBe(true);
      }
    });
  }
});

describe('toJSON', () => {
  const text = readFileSync(resolve(corpusDir, 'full.board.md'), 'utf8');

  it('exposes board metadata, extension keys, columns and agents', () => {
    const m = model(text);
    expect(m.board).toEqual({
      version: 1,
      title: 'Auth Service',
      leaseMs: 7_200_000,
      idPrefix: 'T',
      extensions: { 'x-orchestrator': 'claude' },
    });
    expect(m.columns[0]).toEqual({ id: 'todo', kind: 'backlog', name: 'To Do' });
    expect(m.agents[0]).toEqual({
      id: 'backend-1',
      model: 'sonnet',
      role: 'backend',
      name: 'Backend One',
    });
  });

  it('exposes task fields, acceptance, log and 1-based line ranges', () => {
    const t = model(text).tasks.find((x) => x.id === 'T-002');
    expect(t?.fields).toMatchObject({
      status: 'wip',
      depends: ['T-001', 'T-003'],
      tags: ['api', 'security'],
    });
    expect(t?.unknownFields).toEqual([
      { key: 'estimate', value: '3h', line: 53 },
      { key: 'x-ticket', value: 'AUTH-42', line: 54 },
    ]);
    expect(t?.acceptance.progress).toEqual({ done: 1, total: 3 });
    expect(t?.log).toHaveLength(2);
    expect(t?.lines.heading).toBe(43);
    expect(t?.lines.start).toBe(43);
    expect(t?.lines.end).toBeGreaterThanOrEqual(t?.log[1]?.line ?? 0);
  });

  it('includes derived states only when now is given', () => {
    expect('derived' in model(text)).toBe(false);
    const d = model(text, NOW).derived;
    expect(d?.now).toBe('2026-11-30T22:00:00.000Z');
    expect(d?.states['T-001']).toBe('done');
    expect(d?.states['T-002']).toBe('stale');
  });

  it('includes diagnostics and never leaks the CST or YAML document', () => {
    const m = model('no frontmatter\n');
    expect(m.diagnostics[0]?.code).toBe('BD001');
    expect(m.board).toEqual({ leaseMs: 1_800_000, idPrefix: 'T', extensions: {} });
    const json = JSON.stringify(model(text, NOW));
    expect(json).not.toContain('"cst"');
    expect(json).not.toContain('"document"');
    expect(JSON.parse(json)).toEqual(model(text, NOW));
  });
});

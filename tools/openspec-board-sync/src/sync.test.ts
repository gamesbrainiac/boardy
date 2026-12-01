import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { derive, parse, validate } from '@boardy/core';
import { describe, expect, it } from 'vitest';
import { loadChanges, syncBoard } from './sync.ts';

const FIXTURES = new URL('../fixtures/changes', import.meta.url).pathname;
const NOW = new Date('2026-12-01T10:00:00Z');

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'board-sync-'));
  cpSync(FIXTURES, join(dir, 'openspec', 'changes'), { recursive: true });
  const read = (change: string) =>
    readFileSync(join(dir, 'openspec', 'changes', change, 'tasks.md'), 'utf8');
  const write = (change: string, text: string) =>
    writeFileSync(join(dir, 'openspec', 'changes', change, 'tasks.md'), text);
  return { dir, boardPath: join(dir, 'boardy.board.md'), read, write };
}

const run = (w: ReturnType<typeof workspace>, dryRun = false) =>
  syncBoard({ root: w.dir, boardPath: w.boardPath, now: NOW, dryRun });

describe('syncBoard', () => {
  it('skips archived changes and adds every active task with mapped fields', async () => {
    const w = workspace();
    expect(loadChanges(w.dir).map((c) => c.name)).not.toContain('old-thing');
    const out = await run(w);
    const board = parse(readFileSync(w.boardPath, 'utf8'));
    expect(out.added).toBe(board.tasks.length);
    const t = board.tasks.find((x) => x.id === 'AC-501');
    expect(t?.group).toBe('add-cli');
    expect(t?.depends).toEqual(['AC-404']);
    const unknown = Object.fromEntries(t?.unknownFields.map((f) => [f.key, f.value]) ?? []);
    expect(unknown['x-model']).toBe('sonnet');
    expect(unknown['x-openspec']).toBe('add-cli#5.1');
    expect(board.tasks.find((x) => x.id === 'AC-101')?.depends).toEqual(['ABF-101']);
    expect(board.frontmatter?.data['x-prefixes']).toMatchObject({ 'add-cli': 'AC' });
    expect(validate(board, { now: NOW }).filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('is idempotent: a second sync changes nothing', async () => {
    const w = workspace();
    await run(w);
    const first = readFileSync(w.boardPath, 'utf8');
    const tasksBefore = ['add-cli', 'add-board-format', 'bootstrap-dev-workflow'].map(w.read);
    const out = await run(w);
    expect(readFileSync(w.boardPath, 'utf8')).toBe(first);
    expect(out.added).toBe(0);
    expect(['add-cli', 'add-board-format', 'bootstrap-dev-workflow'].map(w.read)).toEqual(
      tasksBefore,
    );
  });

  it('dry-run writes nothing', async () => {
    const w = workspace();
    const out = await run(w, true);
    expect(out.text).toContain('### AC-501');
    expect(() => readFileSync(w.boardPath, 'utf8')).toThrow();
  });

  it('converges tasks.md ticks onto the board', async () => {
    const w = workspace();
    w.write('add-cli', w.read('add-cli').replace('- [ ] 4.2 ', '- [x] 4.2 '));
    await run(w);
    const board = parse(readFileSync(w.boardPath, 'utf8'));
    const task = board.tasks.find((t) => t.id === 'AC-402');
    expect(task?.status).toBe('done');
    expect(derive(board, NOW).get('AC-402')).toBe('done');
  });

  it('converges board done status onto tasks.md with a targeted line edit', async () => {
    const w = workspace();
    await run(w);
    const before = w.read('add-cli');
    const text = readFileSync(w.boardPath, 'utf8').replace(
      /(### AC-402 [^\n]*\n)status: \w+/,
      '$1status: done',
    );
    writeFileSync(w.boardPath, text);
    const out = await run(w);
    const after = w.read('add-cli');
    expect(out.ticked).toEqual(['add-cli#4.2']);
    const a = before.split('\n');
    const b = after.split('\n');
    const changed = a.flatMap((l, i) => (l === b[i] ? [] : [i]));
    expect(changed).toHaveLength(1);
    expect(b[changed[0] as number]).toMatch(/^- \[x\] 4\.2 /);
    expect(a[changed[0] as number]?.replace('- [ ]', '- [x]')).toBe(b[changed[0] as number]);
    // second run is a no-op
    expect((await run(w)).ticked).toEqual([]);
  });

  it('a fresh board gets id_prefix OPS and an orchestrator agent', async () => {
    const w = workspace();
    await run(w);
    const board = parse(readFileSync(w.boardPath, 'utf8'));
    expect(board.frontmatter?.idPrefix).toBe('OPS');
    expect(board.frontmatter?.data.id_prefix).toBe('OPS');
    expect(board.frontmatter?.agents.get('orchestrator')).toMatchObject({ role: 'orchestrator' });
    for (const id of ['haiku-1', 'sonnet-1', 'opus-1']) {
      expect(board.frontmatter?.agents.has(id)).toBe(true);
    }
  });

  it('an existing board without id_prefix or orchestrator is left without them', async () => {
    const w = workspace();
    await run(w);
    const stripped = readFileSync(w.boardPath, 'utf8')
      .split('\n')
      .filter((l) => !/^id_prefix:/.test(l) && !/^\s+orchestrator:/.test(l))
      .join('\n');
    writeFileSync(w.boardPath, stripped);
    await run(w);
    const after = readFileSync(w.boardPath, 'utf8');
    expect(after).toBe(stripped);
    expect(after).not.toMatch(/^id_prefix:/m);
    expect(after).not.toMatch(/orchestrator:/);
  });

  it('never rewrites existing board tasks', async () => {
    const w = workspace();
    await run(w);
    const edited = readFileSync(w.boardPath, 'utf8').replace(
      '### AC-501 ',
      '### AC-501 Hand edited ',
    );
    writeFileSync(w.boardPath, edited);
    await run(w);
    expect(readFileSync(w.boardPath, 'utf8')).toBe(edited);
  });
});

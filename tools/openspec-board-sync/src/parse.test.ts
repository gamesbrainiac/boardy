import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boardId, deriveAbbreviation, resolveDependency } from './ids.ts';
import { parseTaskLine, parseTasksFile } from './parse.ts';

const fixture = (change: string) =>
  readFileSync(new URL(`../fixtures/changes/${change}/tasks.md`, import.meta.url), 'utf8');

describe('parseTaskLine', () => {
  it('parses a ticked line with a cross-change dependency', () => {
    const line = fixture('add-cli')
      .split('\n')
      .find((l) => l.startsWith('- [x] 1.1 '));
    const task = parseTaskLine(line as string);
    expect(task).toMatchObject({
      checked: true,
      group: 1,
      number: 1,
      model: 'haiku',
      after: ['add-board-format#1.1'],
    });
    expect(task?.description).toMatch(/^Scaffold `packages\/cli`/);
    expect(task?.verify).toMatch(/^`pnpm --filter @boardy\/cli build` produces/);
  });

  it('parses "after:-" as no dependencies and multiple deps', () => {
    expect(parseTaskLine('- [ ] 1.1 [model:haiku] [after:-] Do it; verify: ok')?.after).toEqual([]);
    expect(
      parseTaskLine('- [ ] 2.2 [model:opus] [after:2.1,1.2,add-board-format#3.4] X; verify: y')
        ?.after,
    ).toEqual(['2.1', '1.2', 'add-board-format#3.4']);
  });

  it('splits the description from verify on the last "; verify:"', () => {
    const t = parseTaskLine('- [ ] 3.1 [model:sonnet] [after:-] A; verify: not this; verify: that');
    expect(t?.description).toBe('A; verify: not this');
    expect(t?.verify).toBe('that');
  });

  it('returns undefined for non-task lines', () => {
    expect(parseTaskLine('- Run `pnpm trace --strict`, then archive.')).toBeUndefined();
    expect(parseTaskLine('## 1. Heading')).toBeUndefined();
  });

  it('throws on a numbered task line that does not follow the format', () => {
    expect(() => parseTaskLine('- [ ] 1.1 [model:gpt] [after:-] x; verify: y')).toThrow(/model/);
    expect(() => parseTaskLine('- [ ] 1.1 [model:haiku] [after:-] no verify here')).toThrow(
      /verify/,
    );
  });
});

describe('parseTasksFile on real fixtures', () => {
  it('parses every task of bootstrap-dev-workflow', () => {
    const tasks = parseTasksFile(fixture('bootstrap-dev-workflow'));
    expect(tasks).toHaveLength(13);
    expect(tasks[0]?.number).toBe(1);
    expect(tasks.at(-1)).toMatchObject({ group: 4, number: 3 });
  });

  it('ignores the follow-up bullets of add-cli', () => {
    const tasks = parseTasksFile(fixture('add-cli'));
    expect(tasks.map((t) => `${t.group}.${t.number}`)).toContain('5.1');
    expect(tasks.every((t) => t.model)).toBe(true);
  });
});

describe('id mapping', () => {
  it('maps N.M to PREFIX-(N*100+M)', () => {
    expect(boardId('BDW', 2, 3)).toBe('BDW-203');
    expect(boardId('AC', 5, 1)).toBe('AC-501');
    expect(boardId('AC', 1, 12)).toBe('AC-112');
  });

  it('derives abbreviations from change names', () => {
    expect(deriveAbbreviation('bootstrap-dev-workflow')).toBe('BDW');
    expect(deriveAbbreviation('add-cli')).toBe('AC');
  });

  it('resolves local and cross-change dependencies', () => {
    const prefixes = { 'add-cli': 'AC', 'add-board-format': 'ABF' };
    expect(resolveDependency('1.2', 'add-cli', prefixes)).toBe('AC-102');
    expect(resolveDependency('add-board-format#3.4', 'add-cli', prefixes)).toBe('ABF-304');
    expect(resolveDependency('gone#1.1', 'add-cli', prefixes)).toBeUndefined();
  });
});

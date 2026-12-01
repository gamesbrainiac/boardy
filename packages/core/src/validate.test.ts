import { describe, expect, it } from 'vitest';
import { parse } from './board.js';
import { isIsoTimestamp, validate } from './validate.js';

const head = '---\nboardy: 1\ntitle: T\n---\n\n';
const codes = (text: string) => validate(parse(text)).map((d) => d.code);

describe('isIsoTimestamp', () => {
  it('accepts real UTC instants and rejects the rest', () => {
    expect(isIsoTimestamp('2026-11-30T21:04:00Z')).toBe(true);
    expect(isIsoTimestamp('2026-11-30T21:04:00.5Z')).toBe(true);
    expect(isIsoTimestamp('2026-02-30T21:04:00Z')).toBe(false);
    expect(isIsoTimestamp('2026-11-30T24:00:00Z')).toBe(false);
    expect(isIsoTimestamp('2026-11-30T21:04:00+01:00')).toBe(false);
    expect(isIsoTimestamp('tomorrow')).toBe(false);
  });
});

describe('validate field checks', () => {
  it('reports BD042 with a did-you-mean hint at the line start', () => {
    const [d] = validate(parse(`${head}### T-1 A\nstatus: ready\nStatus: Doing\n`));
    expect(d).toMatchObject({ code: 'BD042', line: 8, column: 1 });
    expect(d?.message).toContain('did you mean `status`');
  });

  it('suggests by edit distance and omits the hint when nothing is close', () => {
    const near = validate(parse(`${head}### T-1 A\nstatus: ready\nTag: x\n`))[0];
    expect(near?.message).toContain('`tags`');
    const far = validate(parse(`${head}### T-1 A\nstatus: ready\nno colon here\n`))[0];
    expect(far?.code).toBe('BD042');
    expect(far?.message).not.toContain('did you mean');
  });

  it('keeps well-formed unknown fields silent and checks only the first duplicate', () => {
    expect(
      codes(`${head}### T-1 A\nstatus: ready\nowner: me\nstatus: nope\npriority: high\n`),
    ).toEqual([]);
  });

  it('checks created and updated timestamps and skips empty values', () => {
    expect(
      codes(
        `${head}### T-1 A\nstatus: ready\ncreated: 2026-13-01T00:00:00Z\nupdated: x\npriority:\n`,
      ),
    ).toEqual(['BD040', 'BD040']);
  });

  it('lists valid column ids in BD021 and priorities in BD041', () => {
    const ds = validate(parse(`${head}### T-1 A\nstatus: blocked\npriority: p1\n`));
    expect(ds.find((d) => d.code === 'BD021')?.message).toContain('backlog, ready, doing');
    expect(ds.find((d) => d.code === 'BD041')?.message).toContain('low, medium, high, urgent');
  });

  it('reports BD013 per invalid agent id and tolerates boards without frontmatter', () => {
    const ds = validate(parse('---\nboardy: 1\nagents:\n  ok-1: {}\n  "Bad Id": {}\n---\n'));
    expect(ds.map((d) => [d.code, d.line])).toEqual([['BD013', 5]]);
    expect(codes('# no frontmatter\n')).toEqual(['BD001']);
    expect(codes('---\nboardy: 1\nagents: [a]\n---\n')).toEqual([]);
  });
});

describe('validate consistency warnings', () => {
  const reg = '---\nboardy: 1\nagents:\n  a-1: {}\n---\n\n';
  const find = (text: string, code: string) => validate(parse(text)).find((d) => d.code === code);

  it('BD110 flags an agent missing from a non-empty registry, on the agent line', () => {
    expect(
      find(`${reg}### T-1 A\nstatus: doing\nagent: zed\nlease: 2026-11-30T21:04:00Z\n`, 'BD110'),
    ).toMatchObject({
      severity: 'warning',
      line: 9,
    });
    expect(
      codes(`${reg}### T-1 A\nstatus: doing\nagent: a-1\nlease: 2026-11-30T21:04:00Z\n`),
    ).toEqual([]);
    expect(codes(`${head}### T-1 A\nstatus: doing\nagent: zed\n`)).toEqual([]);
  });

  it('BD111 reports on the column definition line, only when over the limit', () => {
    const fm = (wip: number) =>
      `---\nboardy: 1\ncolumns:\n  - { id: doing, kind: active, wip: ${wip} }\n---\n\n`;
    const tasks = [1, 2, 3].map((n) => `### T-${n} A\nstatus: doing\nagent: x\n`).join('\n');
    expect(find(fm(2) + tasks, 'BD111')).toMatchObject({ severity: 'warning', line: 4 });
    expect(find(fm(3) + tasks, 'BD111')).toBeUndefined();
  });

  it('BD112 reports active tasks without an agent at the heading', () => {
    expect(find(`${head}### T-1 A\nstatus: doing\n`, 'BD112')).toMatchObject({ line: 6 });
    expect(find(`${head}### T-1 A\nstatus: ready\n`, 'BD112')).toBeUndefined();
  });

  it('BD113 flags a lease without an agent on the lease line', () => {
    expect(
      find(`${head}### T-1 A\nstatus: ready\nlease: 2026-11-30T21:04:00Z\n`, 'BD113'),
    ).toMatchObject({
      severity: 'warning',
      line: 8,
    });
  });

  it('BD114 flags a dependency on a cancelled task on the depends line', () => {
    const text = `${head}### T-1 A\nstatus: cancelled\n\n### T-2 B\nstatus: ready\ndepends: T-1\n`;
    expect(find(text, 'BD114')).toMatchObject({ severity: 'warning', line: 11 });
    expect(find(text.replace('cancelled', 'done'), 'BD114')).toBeUndefined();
  });
});

describe('BD044 invalid-token-count', () => {
  const at = (value: string) =>
    validate(parse(`---\nboardy: 1\nagents:\n  a: { model: x }\n  b: { tokens: ${value} }\n---\n`))
      .filter((d) => d.code === 'BD044')
      .map((d) => d.line);

  it('reports negatives, fractions, text, null, and values above the safe integer', () => {
    for (const v of ['-5', '1.5', 'lots', '~', '"12"', '9007199254740992', '1e400']) {
      expect(at(v), v).toEqual([5]);
    }
  });

  it('accepts zero and Number.MAX_SAFE_INTEGER', () => {
    expect(at('0')).toEqual([]);
    expect(at('9007199254740991')).toEqual([]);
  });

  it('reports a multi-line entry at the entry line', () => {
    const text = '---\nboardy: 1\nagents:\n  b:\n    tokens: -1\n---\n';
    expect(validate(parse(text)).find((d) => d.code === 'BD044')?.line).toBe(4);
  });
});

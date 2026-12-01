import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { removeAgent, setAgent } from './agents.js';
import { parse, serialize } from './board.js';
import { splitLines } from './lines.js';

const id = fc.stringMatching(/^[a-z0-9][a-z0-9_-]{0,6}$/);
const value = fc.oneof(
  fc.stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,8}$/),
  fc.constantFrom('true', '42', 'a: b', 'x, y', '#hash', "it's", '"q"', 'é ☃', ' pad '),
);
const info = fc.record({ model: value, role: value, name: value }, { requiredKeys: [] });

/** Frontmatter lines that are not part of the registry (head and tail use distinct keys). */
const headLines = fc
  .subarray([
    ['title: Plan'],
    ['# a comment'],
    [''],
    ['lease: 30m'],
    ['columns:', '  - { id: todo, kind: backlog }'],
  ])
  .map((groups) => groups.flat());
const tailLines = fc
  .subarray([
    ['# tail comment'],
    ['x-owner: platform # team'],
    [''],
    ['id_prefix: OPS'],
    ['description: |', '  agents: not a key'],
  ])
  .map((groups) => groups.flat());

function entryValue(form: number, inf: { model?: string; role?: string }): string[] {
  const fields = Object.entries(inf).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  if (form === 0) return [`{ ${fields.join(', ')} }`];
  return fields.length === 0 ? ['{}'] : ['', ...fields.map((f) => `    ${f}`)];
}

/** The registry in one of the supported forms, or absent (`[]`). */
const registry = fc
  .tuple(
    fc.constantFrom('absent', 'block-flow', 'block-plain', 'flow-map', 'comments'),
    fc.uniqueArray(fc.tuple(id, info), { selector: ([k]) => k, maxLength: 4 }),
  )
  .map(([form, entries]) => {
    if (form === 'absent') return { lines: [] as string[], ids: [] as string[] };
    const ids = entries.map(([k]) => k);
    if (form === 'flow-map') {
      const items = entries.map(([k, inf]) => `${k}: ${entryValue(0, inf)[0]}`);
      return { lines: [`agents: { ${items.join(', ')} }`], ids };
    }
    const lines = [form === 'comments' ? 'agents: # registry' : 'agents:'];
    entries.forEach(([k, inf], i) => {
      if (form === 'comments') lines.push('  # entry');
      const [first, ...rest] = entryValue(form === 'block-plain' && i % 2 === 0 ? 1 : 0, inf);
      lines.push(first === '' ? `  ${k}:` : `  ${k}: ${first}`, ...rest);
    });
    return { lines, ids };
  });

const op = fc.oneof(
  fc.tuple(fc.constant('set' as const), id, info),
  fc.tuple(fc.constant('remove' as const), id, fc.constant({})),
);

const scenario = fc.record({
  head: headLines,
  tail: tailLines,
  registry,
  ops: fc.array(op, { minLength: 1, maxLength: 3 }),
  pickExisting: fc.nat(),
  eol: fc.constantFrom('\n', '\r\n'),
});

describe('agent registry mutations (property)', () => {
  it('change only the agents range and round-trip', () => {
    fc.assert(
      fc.property(scenario, (s) => {
        const head = ['---', 'boardy: 1', ...s.head];
        const tail = [...s.tail, '---', '', '### T-1 Task', 'agent: x'];
        const text = [...head, ...s.registry.lines, ...tail].join(s.eol) + s.eol;
        let board = parse(text);
        expect(board.frontmatter?.document.errors).toEqual([]);
        const expected = new Map(board.agents);
        for (const [kind, rawId, inf] of s.ops) {
          const target =
            s.registry.ids.length > 0 && s.pickExisting % 2 === 0
              ? (s.registry.ids[s.pickExisting % s.registry.ids.length] as string)
              : rawId;
          if (kind === 'set') {
            board = setAgent(board, target, inf);
            const prior = Object.fromEntries(
              Object.entries(expected.get(target) ?? {}).map(([k, v]) => [k, String(v).trim()]),
            );
            expected.set(target, {
              ...prior,
              ...Object.fromEntries(
                (['model', 'role', 'name'] as const)
                  .filter((k) => inf[k] !== undefined)
                  .map((k) => [k, (inf[k] as string).trim()])
                  .filter(([, v]) => v !== ''),
              ),
            });
            for (const k of ['model', 'role', 'name'] as const) {
              if (inf[k] !== undefined && inf[k].trim() === '') {
                delete (expected.get(target) as Record<string, unknown>)[k];
              }
            }
          } else {
            board = removeAgent(board, target);
            expected.delete(target);
          }
        }
        const out = serialize(board);
        expect(serialize(parse(out))).toBe(out);
        expect(board.frontmatter?.document.errors).toEqual([]);
        expect(new Map(board.agents)).toEqual(expected);

        // Without a registry the `agents:` block is inserted right before the closing fence.
        const absent = s.registry.lines.length === 0;
        const headLen = absent ? head.length + s.tail.length : head.length;
        const tailLen = absent ? tail.length - s.tail.length : tail.length;
        const before = splitLines(text);
        const after = splitLines(out);
        expect(after.slice(0, headLen)).toEqual(before.slice(0, headLen));
        expect(after.slice(after.length - tailLen)).toEqual(before.slice(before.length - tailLen));
        for (const line of after) {
          if (line.eol !== '') expect(line.eol).toBe(s.eol);
        }
      }),
      { numRuns: 300 },
    );
  });
});

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addTask, appendLog, parse, serialize, toggleAcceptance } from './index.js';
import { joinLines, type Line } from './lines.js';

const word = fc.stringMatching(/^[A-Za-z0-9_.-]{1,10}$/);
const bodyLine = fc.constantFrom(
  '',
  'text',
  'Acceptance:',
  '- [ ] one',
  '- [x] two',
  '- [ ] three',
  'Log:',
  '- 2026-11-30T21:04:00Z backend-1: hi',
  '  more',
  '#### Notes',
);
const task = fc.tuple(word, fc.array(bodyLine, { maxLength: 7 }), fc.boolean());

const board = fc
  .tuple(
    fc.array(task, { minLength: 1, maxLength: 5 }),
    fc.constantFrom<Line['eol']>('\n', '\r\n'),
    fc.boolean(),
  )
  .map(([tasks, eol, finalNewline]) => {
    const lines = ['---', 'boardy: 1', 'title: Plan', '---'];
    tasks.forEach(([title, body, hasStatus], i) => {
      lines.push(`### T-${i + 1} ${title}`);
      if (hasStatus) lines.push('status: ready');
      lines.push(...body);
    });
    return joinLines(
      lines.map((text, i) => ({ text, eol: i < lines.length - 1 || finalNewline ? eol : '' })),
    );
  });

function taskLines(text: string, id: string): string[] {
  const b = parse(text);
  const span = b.tasks.find((t) => t.id === id)?.span;
  if (!span) throw new Error(`no ${id}`);
  return b.cst.lines.slice(span.range.start, span.range.end).map((l) => l.text + l.eol);
}

describe('appendLog property', () => {
  it('only touches the target task, adds the entry and round-trips', () => {
    fc.assert(
      fc.property(board, fc.nat(), word, (text, pick, message) => {
        const input = parse(text);
        const target = input.tasks[pick % input.tasks.length];
        if (!target) throw new Error('no tasks');
        const out = serialize(
          appendLog(input, target.id, {
            timestamp: '2026-12-01T10:00:00Z',
            agent: 'agent-1',
            message,
          }),
        );
        expect(serialize(parse(out))).toBe(out);
        for (const t of input.tasks) {
          if (t.id !== target.id) expect(taskLines(out, t.id)).toEqual(taskLines(text, t.id));
        }
        const log = parse(out).tasks.find((t) => t.id === target.id)?.log;
        expect(log?.at(-1)).toMatchObject({ agent: 'agent-1', message });
        expect(log?.length).toBe(target.log.length + 1);
      }),
      { numRuns: 300 },
    );
  });
});

describe('toggleAcceptance property', () => {
  it('changes exactly one line of one task and round-trips', () => {
    fc.assert(
      fc.property(board, fc.nat(), fc.nat(), (text, pick, which) => {
        const input = parse(text);
        const target = input.tasks[pick % input.tasks.length];
        if (!target) throw new Error('no tasks');
        fc.pre(target.acceptance.length > 0);
        const index = which % target.acceptance.length;
        const out = serialize(toggleAcceptance(input, target.id, index));
        expect(serialize(parse(out))).toBe(out);
        for (const t of input.tasks) {
          if (t.id !== target.id) expect(taskLines(out, t.id)).toEqual(taskLines(text, t.id));
        }
        const a = taskLines(text, target.id);
        const b = taskLines(out, target.id);
        expect(b.length).toBe(a.length);
        expect(b.filter((l, i) => l !== a[i]).length).toBe(1);
        const item = parse(out).tasks.find((t) => t.id === target.id)?.acceptance[index];
        expect(item?.checked).toBe(!target.acceptance[index]?.checked);
      }),
      { numRuns: 300 },
    );
  });
});

describe('addTask property', () => {
  it('keeps the existing text as a prefix (modulo a gained final EOL) and round-trips', () => {
    fc.assert(
      fc.property(board, word, (text, title) => {
        const input = parse(text);
        const out = serialize(
          addTask(input, { title, fields: { priority: 'high', status: 'ready' } }),
        );
        expect(serialize(parse(out))).toBe(out);
        const trimmed = text.replace(/(\r\n|\n)$/, '');
        expect(out.startsWith(trimmed)).toBe(true);
        expect(parse(out).tasks.length).toBe(input.tasks.length + 1);
      }),
      { numRuns: 300 },
    );
  });
});

import { describe, expect, it } from 'vitest';
import { parse, serialize } from './board.js';
import { splitLines } from './lines.js';
import {
  addTask,
  appendLog,
  dominantNewline,
  MutationError,
  removeField,
  setField,
  toggleAcceptance,
} from './mutate.js';

const FM = '---\nboardy: 1\ntitle: Plan\n---\n';
const FMC = FM.replace(/\n/g, '\r\n');

function set(body: string, id: string, key: string, value: string): string {
  return serialize(setField(parse(FM + body), id, key, value)).slice(FM.length);
}

describe('setField on an existing field', () => {
  it('replaces only the value and keeps spacing, trailing whitespace and EOL', () => {
    expect(set('### T-1 A\nstatus:   ready  \r\n', 'T-1', 'status', 'doing')).toBe(
      '### T-1 A\nstatus:   doing  \r\n',
    );
    expect(set('### T-1 A\nstatus:ready\n', 'T-1', 'status', 'doing')).toBe(
      '### T-1 A\nstatus:doing\n',
    );
  });

  it('uses a single space when the old value was empty, and trims an emptied value', () => {
    expect(set('### T-1 A\nstatus:\n', 'T-1', 'status', 'doing')).toBe(
      '### T-1 A\nstatus: doing\n',
    );
    expect(set('### T-1 A\nstatus: ready  \n', 'T-1', 'status', '  ')).toBe('### T-1 A\nstatus:\n');
  });

  it('edits the first occurrence of a duplicated key', () => {
    expect(set('### T-1 A\nstatus: a\nstatus: b\n', 'T-1', 'status', 'c')).toBe(
      '### T-1 A\nstatus: c\nstatus: b\n',
    );
  });

  it('returns the same board for a no-op and never mutates its input', () => {
    const board = parse(`${FM}### T-1 A\nstatus: ready\n`);
    const before = serialize(board);
    expect(setField(board, 'T-1', 'status', 'ready')).toBe(board);
    const out = setField(board, 'T-1', 'status', 'done');
    expect(serialize(board)).toBe(before);
    expect(board.tasks[0]?.status).toBe('ready');
    expect(out.tasks[0]?.status).toBe('done');
    expect(out.cst.tasks[0]?.fields[0]?.value).toBe('done');
  });
});

describe('setField on an absent field', () => {
  it('inserts at the canonical position', () => {
    const body = '### T-1 A\nstatus: ready\npriority: high\nx-a: 1\n\nBody\n';
    expect(set(body, 'T-1', 'agent', 'b-1')).toBe(
      '### T-1 A\nstatus: ready\nagent: b-1\npriority: high\nx-a: 1\n\nBody\n',
    );
    expect(set(body, 'T-1', 'owner', 'me')).toBe(
      '### T-1 A\nstatus: ready\npriority: high\nx-a: 1\nowner: me\n\nBody\n',
    );
    expect(set('### T-1 A\nagent: b\n', 'T-1', 'status', 'ready')).toBe(
      '### T-1 A\nstatus: ready\nagent: b\n',
    );
    expect(set('### T-1 A\nstatus: a\n', 'T-1', 'tags', '')).toBe('### T-1 A\nstatus: a\ntags:\n');
  });

  it('inserts directly after the heading when the field block is empty', () => {
    expect(set('### T-1 A\n\nBody\n', 'T-1', 'status', 'ready')).toBe(
      '### T-1 A\nstatus: ready\n\nBody\n',
    );
    expect(set('### T-1 A\n```\nx\n```\n', 'T-1', 'status', 'ready')).toBe(
      '### T-1 A\nstatus: ready\n```\nx\n```\n',
    );
  });

  it('adds a blank separator above description text glued to the heading (edge case 1)', () => {
    const out = set('### T-1 A\nSome description\n', 'T-1', 'status', 'ready');
    expect(out).toBe('### T-1 A\nstatus: ready\n\nSome description\n');
    expect(parse(FM + out).tasks[0]?.status).toBe('ready');
  });

  it('terminates a last line without a newline before appending (edge case 2)', () => {
    expect(set('### T-1 A', 'T-1', 'status', 'ready')).toBe('### T-1 A\nstatus: ready');
    expect(set('### T-1 A\nstatus: a', 'T-1', 'agent', 'b')).toBe('### T-1 A\nstatus: a\nagent: b');
  });

  it("terminates inserted lines with the document's dominant EOL", () => {
    const text = '---\r\nboardy: 1\r\ntitle: P\r\n---\n### T-1 A\r\nstatus: a\r\n';
    const out = serialize(setField(parse(text), 'T-1', 'agent', 'b'));
    expect(out).toBe('---\r\nboardy: 1\r\ntitle: P\r\n---\n### T-1 A\r\nstatus: a\r\nagent: b\r\n');
  });
});

describe('removeField', () => {
  it('deletes exactly the first line with the key', () => {
    const text = `${FM}### T-1 A\nstatus: a\nagent: b\nagent: c\n`;
    const out = serialize(removeField(parse(text), 'T-1', 'agent'));
    expect(out).toBe(`${FM}### T-1 A\nstatus: a\nagent: c\n`);
    expect(splitLines(out)).toHaveLength(splitLines(text).length - 1);
  });

  it('returns the input board when the field is absent', () => {
    const board = parse(`${FM}### T-1 A\nstatus: a\n`);
    expect(removeField(board, 'T-1', 'agent')).toBe(board);
  });
});

describe('errors', () => {
  const board = parse(`${FM}### T-1 A\nstatus: a\n`);
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      expect(e).toBeInstanceOf(MutationError);
      return (e as MutationError).code;
    }
    return undefined;
  };

  it('rejects unknown tasks, invalid keys and multi-line values', () => {
    expect(code(() => setField(board, 'T-9', 'status', 'x'))).toBe('unknown-task');
    expect(code(() => removeField(board, 'T-9', 'status'))).toBe('unknown-task');
    expect(code(() => setField(board, 'T-1', 'Status', 'x'))).toBe('invalid-key');
    expect(code(() => removeField(board, 'T-1', 'a:b'))).toBe('invalid-key');
    expect(code(() => setField(board, 'T-1', 'status', 'a\nb'))).toBe('invalid-value');
  });
});

describe('dominantNewline', () => {
  it('picks the most frequent terminator, first on ties, LF when none', () => {
    expect(dominantNewline(splitLines('a\r\nb\nc\nd'))).toBe('\n');
    expect(dominantNewline(splitLines('a\r\nb\nc'))).toBe('\r\n');
    expect(dominantNewline(splitLines('a\rb\rc\n'))).toBe('\r');
    expect(dominantNewline(splitLines('abc'))).toBe('\n');
  });
});

describe('appendLog', () => {
  const entry = { timestamp: '2026-11-30T21:04:00Z', agent: 'a-1', message: 'did it' };
  const line = '- 2026-11-30T21:04:00Z a-1: did it';

  it('appends to an existing Log section', () => {
    const out = serialize(
      appendLog(
        parse(`${FM}### T-1 A\nstatus: x\n\nLog:\n- 2026-11-30T20:00:00Z a-1: old\n\n### T-2 B\n`),
        'T-1',
        entry,
      ),
    ).slice(FM.length);
    expect(out).toBe(
      `### T-1 A\nstatus: x\n\nLog:\n- 2026-11-30T20:00:00Z a-1: old\n${line}\n\n### T-2 B\n`,
    );
  });

  it('creates Log with a blank separator before trailing blanks, in CRLF', () => {
    const out = serialize(
      appendLog(parse(`${FMC}### T-1 A\r\nstatus: x\r\n\r\n### T-2 B\r\n`), 'T-1', entry),
    );
    expect(out.slice(FMC.length)).toBe(
      `### T-1 A\r\nstatus: x\r\n\r\nLog:\r\n${line}\r\n\r\n### T-2 B\r\n`,
    );
  });

  it('handles a last task without final newline', () => {
    const out = serialize(appendLog(parse(`${FM}### T-1 A\nstatus: x`), 'T-1', entry));
    expect(out.slice(FM.length)).toBe(`### T-1 A\nstatus: x\n\nLog:\n${line}`);
    const out2 = serialize(
      appendLog(
        parse(`${FM}### T-1 A\nstatus: x\n\nLog:\n- 2026-11-30T20:00:00Z a-1: o`),
        'T-1',
        entry,
      ),
    );
    expect(out2.endsWith(`o\n${line}`)).toBe(true);
  });

  it('rejects bad input', () => {
    const b = parse(`${FM}### T-1 A\n`);
    const code = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return (e as MutationError).code;
      }
    };
    expect(code(() => appendLog(b, 'T-9', entry))).toBe('unknown-task');
    expect(code(() => appendLog(b, 'T-1', { ...entry, agent: 'Bad Agent' }))).toBe('invalid-value');
    expect(code(() => appendLog(b, 'T-1', { ...entry, timestamp: '2026-11-30' }))).toBe(
      'invalid-value',
    );
    expect(code(() => appendLog(b, 'T-1', { ...entry, message: 'a\nb' }))).toBe('invalid-value');
    expect(code(() => appendLog(b, 'T-1', { ...entry, message: ' ' }))).toBe('invalid-value');
  });
});

describe('toggleAcceptance', () => {
  const b = parse(`${FM}### T-1 A\nstatus: x\n\nAcceptance:\n- [ ] one\n- [x] two\n`);

  it('flips and sets exactly one line', () => {
    expect(serialize(toggleAcceptance(b, 'T-1', 0)).slice(FM.length)).toContain(
      '- [x] one\n- [x] two',
    );
    expect(serialize(toggleAcceptance(b, 'T-1', 1)).slice(FM.length)).toContain(
      '- [ ] one\n- [ ] two',
    );
    expect(toggleAcceptance(b, 'T-1', 1, true)).toBe(b);
    expect(serialize(toggleAcceptance(b, 'T-1', 0, true))).toContain('- [x] one');
  });

  it('rejects unknown tasks and indexes', () => {
    expect(() => toggleAcceptance(b, 'T-9', 0)).toThrow(MutationError);
    expect(() => toggleAcceptance(b, 'T-1', 2)).toThrow(MutationError);
    expect(() => toggleAcceptance(b, 'T-1', 0.5)).toThrow(MutationError);
  });
});

describe('addTask', () => {
  it('generates the next id for the prefix without padding and uses canonical order', () => {
    const b = parse(
      '---\nboardy: 1\nid_prefix: BD\n---\n### BD-9 A\nstatus: x\n\n### T-40 Z\n### BD-10 B\n',
    );
    const out = serialize(
      addTask(b, { title: ' New ', fields: { priority: 'high', 'x-a': '1', status: 'ready' } }),
    );
    expect(
      out.endsWith('### BD-10 B\n\n### BD-11 New\nstatus: ready\npriority: high\nx-a: 1\n\n'),
    ).toBe(true);
  });

  it('uses an explicit prefix over id_prefix for generated ids', () => {
    const b = parse('---\nboardy: 1\nid_prefix: BD\n---\n### BD-9 A\nstatus: x\n\n### OPS-2 B\n');
    expect(addTask(b, { title: 'N', prefix: 'OPS' }).tasks.at(-1)?.id).toBe('OPS-3');
    expect(addTask(b, { title: 'N' }).tasks.at(-1)?.id).toBe('BD-10');
  });

  it('starts at 1, handles CRLF and no final newline', () => {
    expect(serialize(addTask(parse(`${FM}`), { title: 'A' })).slice(FM.length)).toBe(
      '\n### T-1 A\n\n',
    );
    expect(
      serialize(
        addTask(parse('---\r\nboardy: 1\r\n---\r\n### T-1 A\r\nstatus: x'), {
          title: 'B',
          id: 'T-5',
        }),
      ),
    ).toBe('---\r\nboardy: 1\r\n---\r\n### T-1 A\r\nstatus: x\r\n\r\n### T-5 B\r\n\r\n');
  });

  it('rejects duplicate and invalid ids, titles and fields', () => {
    const b = parse(`${FM}### T-1 A\n`);
    expect(() => addTask(b, { title: 'x', id: 'T-1' })).toThrow(/already exists/);
    expect(() => addTask(b, { title: 'x', id: 'bad' })).toThrow(MutationError);
    expect(() => addTask(b, { title: '' })).toThrow(MutationError);
    expect(() => addTask(b, { title: 'x', fields: { Bad: '1' } })).toThrow(MutationError);
    expect(() => addTask(b, { title: 'x', fields: { tags: 'a\nb' } })).toThrow(MutationError);
    expect(serialize(addTask(b, { title: 'x', fields: { tags: ' ' } }))).toContain('tags:\n');
  });
});

describe('addTask id width', () => {
  it('keeps zero-padded ids padded and never pads unpadded ones', () => {
    const next = (body: string) => {
      const b = addTask(parse(FM + body), { title: 'N' });
      return b.tasks.at(-1)?.id;
    };
    expect(next('### T-012 A\n')).toBe('T-013');
    expect(next('### T-099 A\n')).toBe('T-100');
    expect(next('### T-9 A\n')).toBe('T-10');
  });
});

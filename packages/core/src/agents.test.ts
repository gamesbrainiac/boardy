import { describe, expect, it } from 'vitest';
import { removeAgent, setAgent } from './agents.js';
import { parse, serialize } from './board.js';
import { MutationError } from './mutate.js';

const BODY = '\n### T-1 A\nstatus: ready\n';

function doc(frontmatter: string, body = BODY): string {
  return `---\n${frontmatter}---\n${body}`;
}

function set(text: string, id: string, info: Parameters<typeof setAgent>[2]): string {
  return serialize(setAgent(parse(text), id, info));
}

function remove(text: string, id: string): string {
  return serialize(removeAgent(parse(text), id));
}

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(MutationError);
    return (error as MutationError).code;
  }
  return undefined;
}

describe('setAgent on a block map with flow-style values', () => {
  const fm =
    'boardy: 1\ntitle: P\nagents:\n  haiku-1: { model: haiku, role: scaffolding }\nlease: 30m\n';

  it('appends one flow-valued line at the end of the map, keys in canonical order', () => {
    expect(set(doc(fm), 'qa-1', { name: 'QA', role: 'qa', model: 'haiku' })).toBe(
      doc(
        'boardy: 1\ntitle: P\nagents:\n  haiku-1: { model: haiku, role: scaffolding }\n  qa-1: { model: haiku, role: qa, name: QA }\nlease: 30m\n',
      ),
    );
  });

  it('updates an existing entry in place, merging provided fields over stored ones', () => {
    const out = setAgent(parse(doc(fm)), 'haiku-1', { model: 'sonnet' });
    expect(serialize(out)).toBe(
      doc(
        'boardy: 1\ntitle: P\nagents:\n  haiku-1: { model: sonnet, role: scaffolding }\nlease: 30m\n',
      ),
    );
    expect(out.agents.get('haiku-1')).toEqual({ model: 'sonnet', role: 'scaffolding' });
  });

  it('returns the same board when nothing changes', () => {
    const board = parse(doc('boardy: 1\ntitle: P\nagents:\n  a: { model: x }\n'));
    expect(setAgent(board, 'a', { model: 'x' })).toBe(board);
  });

  it('writes an empty flow map for an entry without fields', () => {
    expect(set(doc(fm), 'b', {})).toContain('\n  b: {}\n');
  });

  it('quotes values that would not read back as plain strings', () => {
    const out = setAgent(parse(doc(fm)), 'b', { model: 'true', role: 'a, b', name: 'Ana: Lead' });
    expect(out.agents.get('b')).toEqual({ model: 'true', role: 'a, b', name: 'Ana: Lead' });
    expect(serialize(out)).toContain('  b: { model: "true", role: "a, b", name: "Ana: Lead" }\n');
  });

  it('keeps plain multi-word names unquoted', () => {
    expect(set(doc(fm), 'b', { name: 'Claude Opus' })).toContain('  b: { name: Claude Opus }\n');
  });

  it('rejects multi-line values', () => {
    expect(codeOf(() => setAgent(parse(doc(fm)), 'b', { name: 'a\nb' }))).toBe('invalid-value');
  });
});

describe('setAgent on plain block entries', () => {
  const fm = 'boardy: 1\nagents:\n  a:\n    model: x\n    role: y\n  b:\n    model: z\ntitle: P\n';

  it('replaces all lines of a multi-line entry with one line', () => {
    expect(set(doc(fm), 'a', { role: 'r' })).toBe(
      doc('boardy: 1\nagents:\n  a: { model: x, role: r }\n  b:\n    model: z\ntitle: P\n'),
    );
  });

  it('inserts after the last entry, including its nested lines', () => {
    expect(set(doc(fm), 'c', { model: 'm' })).toBe(
      doc(
        'boardy: 1\nagents:\n  a:\n    model: x\n    role: y\n  b:\n    model: z\n  c: { model: m }\ntitle: P\n',
      ),
    );
  });

  it('follows the map indent', () => {
    expect(set(doc('boardy: 1\nagents:\n    a: {}\n'), 'b', {})).toBe(
      doc('boardy: 1\nagents:\n    a: {}\n    b: {}\n'),
    );
  });
});

describe('setAgent with comments in the frontmatter', () => {
  const fm =
    '# board config\nboardy: 1 # version\ntitle: P\nagents: # who works here\n  # the scaffolder\n  a: { model: x } # cheap\n  # trailing note\n# after agents\nlease: 30m\n';

  it('keeps every comment line and edits only the entry', () => {
    expect(set(doc(fm), 'a', { model: 'y' })).toBe(
      doc(fm.replace('  a: { model: x } # cheap\n', '  a: { model: y }\n')),
    );
  });

  it('inserts after the last entry, before trailing comments', () => {
    expect(set(doc(fm), 'b', { model: 'z' })).toBe(
      doc(fm.replace('# cheap\n', '# cheap\n  b: { model: z }\n')),
    );
  });

  it('removes only the entry line', () => {
    expect(remove(doc(fm), 'a')).toBe(doc(fm.replace('  a: { model: x } # cheap\n', '')));
  });
});

describe('setAgent on a single-line flow map', () => {
  it('rewrites only that line, keeping other entries verbatim', () => {
    const fm = 'boardy: 1\nagents: { a: { model: x },  "b": {role: y} } # keep\ntitle: P\n';
    expect(set(doc(fm), 'c', { model: 'z' })).toBe(
      doc(
        'boardy: 1\nagents: { a: { model: x }, "b": {role: y}, c: { model: z } } # keep\ntitle: P\n',
      ),
    );
    expect(set(doc(fm), 'a', { role: 'r' })).toBe(
      doc('boardy: 1\nagents: { a: { model: x, role: r }, "b": {role: y} } # keep\ntitle: P\n'),
    );
    expect(remove(doc(fm), 'b')).toBe(
      doc('boardy: 1\nagents: { a: { model: x } } # keep\ntitle: P\n'),
    );
  });

  it('handles an empty flow map', () => {
    expect(set(doc('boardy: 1\nagents: {}\n'), 'a', {})).toBe(
      doc('boardy: 1\nagents: { a: {} }\n'),
    );
    expect(remove(doc('boardy: 1\nagents: { a: {} }\n'), 'a')).toBe(doc('boardy: 1\nagents: {}\n'));
  });

  it('refuses a flow map spanning several lines', () => {
    const text = doc('boardy: 1\nagents: {\n  a: {}\n}\n');
    expect(codeOf(() => setAgent(parse(text), 'b', {}))).toBe('unsupported-yaml');
  });
});

describe('setAgent without a registry', () => {
  it('inserts an agents block before the closing fence', () => {
    expect(set(doc('boardy: 1\ntitle: P\n'), 'qa-1', { model: 'haiku' })).toBe(
      doc('boardy: 1\ntitle: P\nagents:\n  qa-1: { model: haiku }\n'),
    );
  });

  it('fills an empty or null agents key', () => {
    expect(set(doc('boardy: 1\nagents:\ntitle: P\n'), 'a', {})).toBe(
      doc('boardy: 1\nagents:\n  a: {}\ntitle: P\n'),
    );
    expect(set(doc('boardy: 1\nagents: ~\ntitle: P\n'), 'a', {})).toBe(
      doc('boardy: 1\nagents:\n  a: {}\ntitle: P\n'),
    );
  });

  it('works on an empty frontmatter', () => {
    const out = setAgent(parse('---\n---\n'), 'a', { model: 'm' });
    expect(serialize(out)).toBe('---\nagents:\n  a: { model: m }\n---\n');
  });

  it('refuses a board without frontmatter', () => {
    expect(codeOf(() => setAgent(parse('# Plan\n'), 'a', {}))).toBe('unsupported-yaml');
    expect(codeOf(() => removeAgent(parse('# Plan\n'), 'a'))).toBe('unsupported-yaml');
  });
});

describe('CRLF', () => {
  const crlf = (s: string) => s.replace(/\n/g, '\r\n');

  it('inserts lines with the dominant terminator', () => {
    const text = crlf(doc('boardy: 1\nagents:\n  a: { model: x }\n'));
    expect(set(text, 'b', { model: 'y' })).toBe(
      crlf(doc('boardy: 1\nagents:\n  a: { model: x }\n  b: { model: y }\n')),
    );
    expect(set(crlf(doc('boardy: 1\n')), 'b', {})).toBe(crlf(doc('boardy: 1\nagents:\n  b: {}\n')));
  });

  it('replaces and removes entries keeping CRLF', () => {
    const text = crlf(doc('boardy: 1\nagents:\n  a:\n    model: x\n  b: {}\ntitle: P\n'));
    expect(set(text, 'a', { model: 'y' })).toBe(
      crlf(doc('boardy: 1\nagents:\n  a: { model: y }\n  b: {}\ntitle: P\n')),
    );
    expect(remove(text, 'a')).toBe(crlf(doc('boardy: 1\nagents:\n  b: {}\ntitle: P\n')));
  });
});

describe('removeAgent', () => {
  it('deletes the entry lines', () => {
    const text = doc('boardy: 1\nagents:\n  a: {}\n  b:\n    model: x\n# c\ntitle: P\n');
    expect(remove(text, 'b')).toBe(doc('boardy: 1\nagents:\n  a: {}\n# c\ntitle: P\n'));
  });

  it('leaves an empty agents key after removing the last entry', () => {
    const out = removeAgent(parse(doc('boardy: 1\nagents:\n  a: {}\n')), 'a');
    expect(serialize(out)).toBe(doc('boardy: 1\nagents:\n'));
    expect(out.agents.size).toBe(0);
  });

  it('returns the input board for an unknown id or a missing registry', () => {
    const board = parse(doc('boardy: 1\nagents:\n  a: {}\n'));
    expect(removeAgent(board, 'zz')).toBe(board);
    const bare = parse(doc('boardy: 1\n'));
    expect(removeAgent(bare, 'a')).toBe(bare);
  });
});

describe('errors', () => {
  const board = parse(doc('boardy: 1\nagents:\n  a: {}\n'));

  it('rejects invalid agent ids', () => {
    for (const id of ['Bad Id', '', '-a', 'A', 'a.b']) {
      expect(codeOf(() => setAgent(board, id, {}))).toBe('invalid-agent-id');
      expect(codeOf(() => removeAgent(board, id))).toBe('invalid-agent-id');
    }
  });

  it('refuses anchors and aliases in agents', () => {
    for (const fm of [
      'boardy: 1\nagents:\n  a: &base { model: x }\n  b: *base\n',
      'boardy: 1\nagents: &reg\n  a: {}\n',
      'boardy: 1\nbase: &m x\nagents:\n  a: { model: *m }\n',
    ]) {
      expect(codeOf(() => setAgent(parse(doc(fm)), 'c', {}))).toBe('unsupported-yaml');
      expect(codeOf(() => removeAgent(parse(doc(fm)), 'a'))).toBe('unsupported-yaml');
    }
  });

  it('refuses a non-map registry or invalid YAML', () => {
    expect(codeOf(() => setAgent(parse(doc('boardy: 1\nagents: [a]\n')), 'b', {}))).toBe(
      'unsupported-yaml',
    );
    expect(codeOf(() => setAgent(parse(doc('boardy: 1\nagents: x\n')), 'b', {}))).toBe(
      'unsupported-yaml',
    );
    expect(codeOf(() => setAgent(parse(doc('boardy: [1\n')), 'b', {}))).toBe('unsupported-yaml');
    expect(codeOf(() => setAgent(parse(doc('- a\n')), 'b', {}))).toBe('unsupported-yaml');
  });

  it('does not touch the input board', () => {
    const text = doc('boardy: 1\nagents:\n  a: {}\n');
    const input = parse(text);
    setAgent(input, 'b', {});
    removeAgent(input, 'a');
    expect(serialize(input)).toBe(text);
  });
});

describe('agent token counts', () => {
  const fm =
    'boardy: 1\nagents:\n  a: { model: sonnet, tokens: 500 }\n  b: { model: x }\nlease: 30m\n';

  it('preserves the stored count when an update omits tokens', () => {
    const out = setAgent(parse(doc(fm)), 'a', { role: 'impl' });
    expect(serialize(out)).toBe(
      doc(
        'boardy: 1\nagents:\n  a: { model: sonnet, role: impl, tokens: 500 }\n  b: { model: x }\nlease: 30m\n',
      ),
    );
    expect(out.agents.get('a')?.tokens).toBe(500);
  });

  it('updating only the role keeps model and tokens', () => {
    expect(serialize(setAgent(parse(doc(fm)), 'a', { role: 'implementation' }))).toBe(
      doc(
        'boardy: 1\nagents:\n  a: { model: sonnet, role: implementation, tokens: 500 }\n  b: { model: x }\nlease: 30m\n',
      ),
    );
  });

  it('an empty string clears a text field', () => {
    expect(set(doc(fm), 'a', { model: '' })).toContain('  a: { tokens: 500 }\n');
  });

  it('replaces the count when tokens is given, and accepts zero', () => {
    expect(set(doc(fm), 'a', { model: 'sonnet', tokens: 7 })).toContain(
      '  a: { model: sonnet, tokens: 7 }\n',
    );
    expect(set(doc(fm), 'b', { tokens: 0 })).toContain('  b: { model: x, tokens: 0 }\n');
  });

  it('writes keys in canonical order: model, role, name, tokens', () => {
    expect(set(doc(fm), 'c', { tokens: 9, name: 'N', role: 'r', model: 'm' })).toContain(
      '  c: { model: m, role: r, name: N, tokens: 9 }\n',
    );
  });

  it('accepts Number.MAX_SAFE_INTEGER and rejects anything above or malformed', () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(setAgent(parse(doc(fm)), 'c', { tokens: max }).agents.get('c')?.tokens).toBe(max);
    for (const bad of [max + 1, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(codeOf(() => setAgent(parse(doc(fm)), 'c', { tokens: bad }))).toBe(
        'invalid-token-count',
      );
    }
  });

  it('keeps every line outside the agents map unchanged', () => {
    const before = doc(fm).split('\n');
    const after = set(doc(fm), 'a', { role: 'impl' }).split('\n');
    expect(after.filter((l) => !l.startsWith('  a:'))).toEqual(
      before.filter((l) => !l.startsWith('  a:')),
    );
    expect(after).toHaveLength(before.length);
  });
});

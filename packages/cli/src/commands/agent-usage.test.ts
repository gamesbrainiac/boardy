import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { withBoardTransaction } from '../transaction.js';
import { agentUsageCommand, parseTokens } from './agent.js';

const BOARD = `---
boardy: 1
title: Plan
agents:
  sonnet-1: { model: sonnet }
---

### T-001 Work
status: ready
`;

describe('agent usage', () => {
  it('two parallel +100 calls on a count of 0 end at 200', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'boardy-usage-'));
    const path = join(dir, 'plan.board.md');
    writeFileSync(path, BOARD);
    const run = (agent: string) =>
      withBoardTransaction(
        { path, agent, now: new Date('2026-11-30T20:00:00Z'), env: {} },
        agentUsageCommand('sonnet-1', 100, {}),
      );
    const results = await Promise.all([run('a1'), run('a2')]);
    expect(results.map((r) => r.result.tokens).sort()).toEqual([100, 200]);
    expect(readFileSync(path, 'utf8')).toContain('sonnet-1: { model: sonnet, tokens: 200 }');
  });

  it('parses only plain non-negative integers', () => {
    expect(parseTokens('0')).toBe(0);
    for (const bad of ['-3', '1.5', 'abc', '', '1e3', '99999999999999999999']) {
      expect(() => parseTokens(bad)).toThrow();
    }
  });
});

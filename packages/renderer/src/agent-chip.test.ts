import { describe, expect, it } from 'vitest';
import { agentColor, agentHue, fnv1a, initials } from './agent-chip.js';

describe('fnv1a', () => {
  it('matches the published 32-bit FNV-1a test vectors', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });

  it('is unsigned 32-bit and hashes UTF-8 bytes', () => {
    expect(fnv1a('é')).toBe(fnv1a('é'));
    expect(fnv1a('é')).not.toBe(fnv1a('e'));
    expect(fnv1a('backend-1')).toBeGreaterThanOrEqual(0);
    expect(fnv1a('backend-1')).toBeLessThanOrEqual(0xffffffff);
  });
});

describe('agentColor', () => {
  it('is deterministic and an hsl() string with hue from the hash', () => {
    expect(agentColor('backend-1')).toBe(agentColor('backend-1'));
    expect(agentHue('backend-1')).toBe(fnv1a('backend-1') % 360);
    expect(agentColor('backend-1')).toBe(`hsl(${agentHue('backend-1')} 55% 40%)`);
  });

  it('differs for different agents', () => {
    expect(agentColor('backend-1')).not.toBe(agentColor('reviewer'));
  });
});

describe('initials', () => {
  it('uses the first letter of the first two segments', () => {
    expect(initials('backend-1')).toBe('B1');
    expect(initials('frontend_dev_2')).toBe('FD');
    expect(initials('Claude Code')).toBe('CC');
  });

  it('uses the first two characters of a single segment', () => {
    expect(initials('reviewer')).toBe('RE');
    expect(initials('x')).toBe('X');
  });

  it('falls back to ? when nothing alphanumeric remains', () => {
    expect(initials('')).toBe('?');
    expect(initials('--')).toBe('?');
  });
});

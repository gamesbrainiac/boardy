import { describe, expect, it, vi } from 'vitest';

const spawn = vi.fn();
vi.mock('node:child_process', () => ({ spawn: (...a: unknown[]) => spawn(...a) }));
const { openBrowser } = await import('./view.js');

describe('openBrowser', () => {
  it('spawns a detached opener and ignores its errors', () => {
    const child = { on: vi.fn(), unref: vi.fn() };
    spawn.mockReturnValue(child);
    openBrowser('http://127.0.0.1:1/');
    expect(spawn).toHaveBeenCalledWith(
      expect.any(String),
      expect.arrayContaining(['http://127.0.0.1:1/']),
      expect.objectContaining({ detached: true, stdio: 'ignore' }),
    );
    expect(child.unref).toHaveBeenCalled();
  });

  it('swallows synchronous spawn failures', () => {
    spawn.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => openBrowser('http://x/')).not.toThrow();
  });
});

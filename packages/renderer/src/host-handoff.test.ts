import { describe, expect, it, vi } from 'vitest';

describe('getVsCodeApi', () => {
  it('prefers the bridge hand-off and never calls acquireVsCodeApi again', async () => {
    vi.resetModules();
    const { getVsCodeApi } = await import('./host.js');
    const handed = { postMessage: vi.fn() };
    const acquire = vi.fn(() => {
      throw new Error('An instance of the VS Code API has already been acquired');
    });
    const win = { boardyVsCodeApi: handed, acquireVsCodeApi: acquire } as unknown as Window;
    expect(getVsCodeApi(win)).toBe(handed);
    expect(acquire).not.toHaveBeenCalled();
  });

  it('falls back to acquiring once and caching when there is no hand-off', async () => {
    vi.resetModules();
    const { getVsCodeApi } = await import('./host.js');
    const api = { postMessage: vi.fn() };
    const acquire = vi.fn(() => api);
    const win = { acquireVsCodeApi: acquire } as unknown as Window;
    expect(getVsCodeApi(win)).toBe(api);
    expect(getVsCodeApi(win)).toBe(api);
    expect(acquire).toHaveBeenCalledTimes(1);
  });
});

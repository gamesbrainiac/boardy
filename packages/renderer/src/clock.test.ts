import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClockController, REDERIVE_INTERVAL_MS } from './clock.js';

function host() {
  const controllers: unknown[] = [];
  return {
    controllers,
    requestUpdate: vi.fn(),
    addController: (c: unknown) => controllers.push(c),
    removeController: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

describe('ClockController', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts an interval on connect when active and requests updates every 30s', () => {
    const h = host();
    const c = new ClockController(h, () => true);
    c.hostConnected();
    vi.advanceTimersByTime(REDERIVE_INTERVAL_MS * 2);
    expect(REDERIVE_INTERVAL_MS).toBe(30_000);
    expect(h.requestUpdate).toHaveBeenCalledTimes(2);
  });

  it('does not run a timer when inactive (now is set)', () => {
    const h = host();
    const c = new ClockController(h, () => false);
    c.hostConnected();
    vi.advanceTimersByTime(REDERIVE_INTERVAL_MS * 3);
    expect(h.requestUpdate).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops when it becomes inactive and restarts when active again', () => {
    const h = host();
    let active = true;
    const c = new ClockController(h, () => active);
    c.hostConnected();
    active = false;
    c.hostUpdated();
    expect(vi.getTimerCount()).toBe(0);
    active = true;
    c.hostUpdated();
    expect(vi.getTimerCount()).toBe(1);
  });

  it('clears the timer on disconnect', () => {
    const h = host();
    const c = new ClockController(h, () => true);
    c.hostConnected();
    c.hostDisconnected();
    vi.advanceTimersByTime(REDERIVE_INTERVAL_MS * 3);
    expect(vi.getTimerCount()).toBe(0);
    expect(h.requestUpdate).not.toHaveBeenCalled();
  });
});

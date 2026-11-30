import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** How often derived states are recomputed when no `now` is injected. */
export const REDERIVE_INTERVAL_MS = 30_000;

/**
 * Re-renders its host every 30s while `isActive()` is true (i.e. `now` is unset), so leases
 * that expire show as stale without new input. The timer is cleared on disconnect.
 */
export class ClockController implements ReactiveController {
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly isActive: () => boolean,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this.sync();
  }

  hostUpdated(): void {
    this.sync();
  }

  hostDisconnected(): void {
    this.stop();
  }

  private sync(): void {
    if (this.isActive()) {
      this.timer ??= setInterval(() => this.host.requestUpdate(), REDERIVE_INTERVAL_MS);
    } else {
      this.stop();
    }
  }

  private stop(): void {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
  }
}

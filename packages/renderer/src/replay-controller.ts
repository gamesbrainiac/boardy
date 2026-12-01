import type { BoardHistory, HistoryEvent } from '@boardy/core';
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { describeEvent } from './replay-model.js';

export type ReplaySpeed = 1 | 2 | 4;

/** Milliseconds per step at each speed (design: "Pacing"). */
export const REPLAY_STEP_MS: Readonly<Record<ReplaySpeed, number>> = { 1: 600, 2: 300, 4: 150 };

/** Injectable timer, so playback is deterministic under fake clocks. */
export interface ReplayTimer {
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

const GLOBAL_TIMER: ReplayTimer = {
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

/**
 * Replay mode state and playback for the graph view. `step` is the number of history events
 * applied (0..total). Every change requests a host update. Playback pauses at the last step,
 * on manual stepping, on exit and on host disconnect.
 */
export class ReplayController implements ReactiveController {
  active = false;
  playing = false;
  step = 0;
  speed: ReplaySpeed = 1;
  private handle: unknown;
  private readonly timer: ReplayTimer;

  constructor(
    private readonly host: ReactiveControllerHost,
    private hist: BoardHistory,
    timer?: ReplayTimer,
  ) {
    this.timer = timer ?? GLOBAL_TIMER;
    host.addController(this);
  }

  get history(): BoardHistory {
    return this.hist;
  }

  get total(): number {
    return this.hist.events.length;
  }

  /** The last applied event, or undefined at step 0. */
  get event(): HistoryEvent | undefined {
    return this.step > 0 ? this.hist.events[this.step - 1] : undefined;
  }

  /** Readout text for the current event, e.g. "T-001 claimed by a"; empty at step 0. */
  get description(): string {
    const event = this.event;
    return event ? describeEvent(event) : '';
  }

  hostDisconnected(): void {
    this.stopTimer();
    this.playing = false;
  }

  enter(): void {
    this.stopTimer();
    this.active = true;
    this.playing = false;
    this.step = 0;
    this.host.requestUpdate();
  }

  exit(): void {
    this.stopTimer();
    this.active = false;
    this.playing = false;
    this.step = 0;
    this.host.requestUpdate();
  }

  play(): void {
    if (!this.active) return;
    if (this.step >= this.total) this.step = 0;
    this.playing = true;
    this.startTimer();
    this.host.requestUpdate();
  }

  pause(): void {
    this.stopTimer();
    this.playing = false;
    this.host.requestUpdate();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  stepForward(): void {
    this.seek(this.step + 1);
  }

  stepBack(): void {
    this.seek(this.step - 1);
  }

  /** Jump to step `n`, rounded and clamped to 0..total; pauses playback. */
  seek(n: number): void {
    if (!this.active) return;
    this.stopTimer();
    this.playing = false;
    this.step = this.clamp(n);
    this.host.requestUpdate();
  }

  setSpeed(speed: ReplaySpeed): void {
    this.speed = speed;
    if (this.playing) this.startTimer();
    this.host.requestUpdate();
  }

  /** New history from a live update: the step is clamped and replay mode stays on. */
  updateHistory(hist: BoardHistory): void {
    this.hist = hist;
    this.step = this.clamp(this.step);
    if (this.playing && this.step >= this.total) this.pause();
    else this.host.requestUpdate();
  }

  private clamp(n: number): number {
    return Math.max(0, Math.min(Math.round(n), this.total));
  }

  private tick(): void {
    this.step = this.clamp(this.step + 1);
    if (this.step >= this.total) this.pause();
    else this.host.requestUpdate();
  }

  private startTimer(): void {
    this.stopTimer();
    this.handle = this.timer.setInterval(() => this.tick(), REPLAY_STEP_MS[this.speed]);
  }

  private stopTimer(): void {
    if (this.handle !== undefined) this.timer.clearInterval(this.handle);
    this.handle = undefined;
  }
}

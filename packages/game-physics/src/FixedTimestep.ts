export interface FixedTimestepResult {
  /** Number of fixed steps executed during this frame. */
  readonly steps: number;
  /** Interpolation factor between the previous and the current step (0 … 1). */
  readonly alpha: number;
  /** Simulation time discarded because `maxSubSteps` was reached, s. */
  readonly droppedTime: number;
}

/**
 * Accumulator for a fixed simulation rate, independent of the render frame rate (D-006).
 * Pure TypeScript; no Rapier or DOM dependency.
 */
export class FixedTimestep {
  readonly stepSeconds: number;
  readonly maxSubSteps: number;
  readonly maxFrameTime: number;
  private accumulator = 0;
  /** Set by `reset()`; lets `advance()` notice a reset made from inside its own step callback. */
  private resetRequested = false;

  constructor(stepSeconds: number, maxSubSteps: number, maxFrameTime: number) {
    if (!(stepSeconds > 0) || !(maxSubSteps >= 1) || !(maxFrameTime > 0)) {
      throw new RangeError('FixedTimestep: stepSeconds, maxSubSteps and maxFrameTime must be positive');
    }
    this.stepSeconds = stepSeconds;
    this.maxSubSteps = maxSubSteps;
    this.maxFrameTime = maxFrameTime;
  }

  advance(frameSeconds: number, step: (dt: number) => void): FixedTimestepResult {
    const frame = Number.isFinite(frameSeconds) && frameSeconds > 0 ? Math.min(frameSeconds, this.maxFrameTime) : 0;
    this.accumulator += frame;
    this.resetRequested = false;
    let steps = 0;
    while (this.accumulator >= this.stepSeconds && steps < this.maxSubSteps) {
      step(this.stepSeconds);
      steps++;
      if (this.resetRequested) {
        // The step reset the simulation (e.g. respawn): the rest of this frame's time is discarded.
        this.resetRequested = false;
        this.accumulator = 0;
        return { steps, alpha: 0, droppedTime: 0 };
      }
      this.accumulator -= this.stepSeconds;
    }
    let droppedTime = 0;
    if (this.accumulator >= this.stepSeconds) {
      const remainder = this.accumulator % this.stepSeconds;
      droppedTime = this.accumulator - remainder;
      this.accumulator = remainder;
    }
    return { steps, alpha: this.accumulator / this.stepSeconds, droppedTime };
  }

  /** Discards accumulated time. Safe to call from inside the `advance()` step callback. */
  reset(): void {
    this.accumulator = 0;
    this.resetRequested = true;
  }
}

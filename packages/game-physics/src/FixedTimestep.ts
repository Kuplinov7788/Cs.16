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
  private accumulator = 0;

  constructor(
    readonly stepSeconds: number,
    readonly maxSubSteps: number,
    readonly maxFrameTime: number,
  ) {
    if (!(stepSeconds > 0) || !(maxSubSteps >= 1) || !(maxFrameTime > 0)) {
      throw new RangeError('FixedTimestep: stepSeconds, maxSubSteps and maxFrameTime must be positive');
    }
  }

  advance(frameSeconds: number, step: (dt: number) => void): FixedTimestepResult {
    const frame = Number.isFinite(frameSeconds) && frameSeconds > 0 ? Math.min(frameSeconds, this.maxFrameTime) : 0;
    this.accumulator += frame;
    let steps = 0;
    while (this.accumulator >= this.stepSeconds && steps < this.maxSubSteps) {
      step(this.stepSeconds);
      this.accumulator -= this.stepSeconds;
      steps++;
    }
    let droppedTime = 0;
    if (this.accumulator >= this.stepSeconds) {
      const remainder = this.accumulator % this.stepSeconds;
      droppedTime = this.accumulator - remainder;
      this.accumulator = remainder;
    }
    return { steps, alpha: this.accumulator / this.stepSeconds, droppedTime };
  }

  reset(): void {
    this.accumulator = 0;
  }
}

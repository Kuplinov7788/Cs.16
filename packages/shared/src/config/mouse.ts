/** Mouse look configuration. Sensitivity itself is a user setting (see settings.ts). */
export interface MouseConfig {
  /** Radians of rotation per pixel of mouse movement at sensitivity 1.0. */
  readonly baseRadiansPerPixel: number;
  readonly minSensitivity: number;
  readonly maxSensitivity: number;
  readonly defaultSensitivity: number;
  readonly sensitivityStep: number;
  /** Vertical look limit, degrees (anatomical limit; yaw is unlimited). */
  readonly pitchLimitDeg: number;
  /**
   * Right after the pointer gets locked, some browsers emit one bogus huge delta. Events larger than
   * `maxDeltaPerEvent` (px or raw counts) are dropped, but only within `lockSpikeWindowMs` of locking:
   * later, large deltas are real fast flicks and must never be lost (BR-001).
   */
  readonly maxDeltaPerEvent: number;
  readonly lockSpikeWindowMs: number;
}

export const DEFAULT_MOUSE_CONFIG: MouseConfig = Object.freeze({
  baseRadiansPerPixel: 0.0022,
  minSensitivity: 0.1,
  maxSensitivity: 5,
  defaultSensitivity: 1,
  sensitivityStep: 0.05,
  pitchLimitDeg: 89,
  maxDeltaPerEvent: 400,
  lockSpikeWindowMs: 100,
});

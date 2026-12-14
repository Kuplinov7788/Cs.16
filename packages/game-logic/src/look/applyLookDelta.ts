import { clamp, degToRad, wrapAngle, type MouseConfig } from '@tactical/shared';

export interface LookAngles {
  /** Radians, wrapped to (-PI, PI]. 360° free. */
  readonly yaw: number;
  /** Radians, clamped to ±pitchLimitDeg. */
  readonly pitch: number;
}

export interface LookOptions {
  readonly sensitivity: number;
  readonly invertY: boolean;
  readonly mouse: MouseConfig;
}

/**
 * Applies a mouse delta (pixels) to view angles.
 * Mouse right → turn right (yaw decreases), mouse down → look down (pitch decreases), unless inverted.
 */
export const applyLookDelta = (look: LookAngles, dx: number, dy: number, options: LookOptions): LookAngles => {
  const { mouse } = options;
  const sensitivity = clamp(options.sensitivity, mouse.minSensitivity, mouse.maxSensitivity);
  const k = mouse.baseRadiansPerPixel * sensitivity;
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const pitchLimit = degToRad(mouse.pitchLimitDeg);
  const ySign = options.invertY ? -1 : 1;
  return {
    yaw: wrapAngle(look.yaw - safeDx * k),
    pitch: clamp(look.pitch - ySign * safeDy * k, -pitchLimit, pitchLimit),
  };
};

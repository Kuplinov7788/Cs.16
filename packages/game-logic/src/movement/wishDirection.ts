export interface WishDirection {
  /** Unit direction on the XZ plane (zero vector when there is no input). */
  readonly x: number;
  readonly z: number;
  /** 0 … 1 — input strength (diagonal input is normalised to 1, never faster). */
  readonly magnitude: number;
}

/**
 * Converts local input (forward/right in -1…1) to a world-space direction for the given yaw.
 * Convention (D-008): yaw = 0 looks towards -Z, positive yaw turns left.
 */
export const computeWishDirection = (forward: number, right: number, yaw: number): WishDirection => {
  const f = Number.isFinite(forward) ? Math.max(-1, Math.min(1, forward)) : 0;
  const r = Number.isFinite(right) ? Math.max(-1, Math.min(1, right)) : 0;
  const length = Math.hypot(f, r);
  if (length < 1e-6) return { x: 0, z: 0, magnitude: 0 };
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // forward vector (-sin, -cos), right vector (cos, -sin)
  const x = (-sin * f + cos * r) / length;
  const z = (-cos * f - sin * r) / length;
  return { x, z, magnitude: Math.min(1, length) };
};

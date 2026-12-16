import type { Vec3 } from '../math/vec3.ts';
import type { SurfaceMaterial } from './map.ts';

export type Stance = 'standing' | 'crouching';

/** Complete movement state of one player. Pure data: serialisable, used for prediction/reconciliation. */
export interface PlayerMovementState {
  /** Feet position, metres. */
  readonly position: Vec3;
  /** Velocity, m/s. */
  readonly velocity: Vec3;
  readonly grounded: boolean;
  readonly stance: Stance;
  /** 0 = fully standing, 1 = fully crouched. Smoothed; drives camera height. */
  readonly crouchAmount: number;
  /** Seconds since the player last stood on the ground (coyote time). */
  readonly timeSinceGrounded: number;
  /** Remaining seconds of a buffered jump request. */
  readonly jumpBufferTimer: number;
  /** Surface under the feet; null while airborne or unknown. */
  readonly surface: SurfaceMaterial | null;
}

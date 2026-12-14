/** Player movement tuning. Units: m, s, m/s, m/s². See decisions.md D-018. */
export interface MovementConfig {
  /** Default ground speed (no modifier keys). */
  readonly walkSpeed: number;
  /** Ground speed while sprinting (Shift). */
  readonly runSpeed: number;
  /** Ground speed while crouched. */
  readonly crouchSpeed: number;
  /** Rate the horizontal velocity approaches the target while there is movement input. */
  readonly groundAcceleration: number;
  /** Rate the horizontal velocity approaches zero without input (friction). */
  readonly groundDeceleration: number;
  /** Horizontal acceleration while airborne (air control). Momentum is kept without input. */
  readonly airAcceleration: number;
  /** Apex height of a standing jump on flat ground. */
  readonly jumpHeight: number;
  /** Terminal falling speed. */
  readonly maxFallSpeed: number;
  /** A jump is still allowed this long after walking off a ledge. */
  readonly coyoteTime: number;
  /** A jump pressed this long before landing is executed on landing. */
  readonly jumpBufferTime: number;
  /** Speed of the visual crouch transition (crouchAmount units per second). */
  readonly crouchTransitionSpeed: number;
  /** Whether Shift increases speed while crouched. */
  readonly allowSprintWhileCrouched: boolean;
}

export const DEFAULT_MOVEMENT_CONFIG: MovementConfig = Object.freeze({
  walkSpeed: 4.2,
  runSpeed: 6.4,
  crouchSpeed: 2.0,
  groundAcceleration: 45,
  groundDeceleration: 35,
  airAcceleration: 12,
  jumpHeight: 1.05,
  maxFallSpeed: 40,
  coyoteTime: 0.1,
  jumpBufferTime: 0.12,
  crouchTransitionSpeed: 9,
  allowSprintWhileCrouched: false,
});

/** Initial vertical velocity needed to reach `jumpHeight` under `gravity` (v = sqrt(2 g h)). */
export const jumpVelocityFor = (jumpHeight: number, gravity: number): number => Math.sqrt(2 * gravity * jumpHeight);

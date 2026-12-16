import {
  jumpVelocityFor,
  lerp,
  moveTowards,
  type CharacterCollider,
  type MovementConfig,
  type MovementInput,
  type PhysicsConfig,
  type PlayerMovementState,
  type Stance,
} from '@tactical/shared';
import { computeWishDirection } from './wishDirection.ts';

export interface MovementContext {
  readonly movement: MovementConfig;
  readonly physics: PhysicsConfig;
}

/** Below this the character is considered to be moving upwards (prevents double jumps). */
const ASCENDING_EPSILON = 0.01;

/** Moves a 2D vector towards a target by at most `maxDelta` (length of the change). */
const moveTowards2 = (
  x: number,
  z: number,
  targetX: number,
  targetZ: number,
  maxDelta: number,
): { x: number; z: number } => {
  const dx = targetX - x;
  const dz = targetZ - z;
  const dist = Math.hypot(dx, dz);
  if (dist <= maxDelta || dist < 1e-9) return { x: targetX, z: targetZ };
  const k = maxDelta / dist;
  return { x: x + dx * k, z: z + dz * k };
};

/** Target ground speed for the current stance and modifiers. */
export const targetSpeedFor = (stance: Stance, sprint: boolean, config: MovementConfig): number => {
  if (stance === 'crouching') {
    return sprint && config.allowSprintWhileCrouched ? config.walkSpeed : config.crouchSpeed;
  }
  return sprint ? config.runSpeed : config.walkSpeed;
};

/** Eye height above the feet for a crouch blend value (0 standing … 1 crouched). */
export const eyeHeightFor = (crouchAmount: number, physics: PhysicsConfig): number =>
  lerp(physics.character.standingEyeHeight, physics.character.crouchingEyeHeight, crouchAmount);

/**
 * Advances one player's movement by one fixed tick.
 *
 * Pure with respect to game state: returns a new state object. The only side effect is on the
 * supplied `collider` (its position/shape), which is the collision backend for this player.
 * The same function runs on the client (prediction) and on the server (authority).
 * `speedScale` multiplies the target speed (the active weapon's `moveSpeedMultiplier`).
 */
export const stepMovement = (
  state: PlayerMovementState,
  input: MovementInput,
  collider: CharacterCollider,
  ctx: MovementContext,
  dt: number,
  speedScale = 1,
): PlayerMovementState => {
  const { movement, physics } = ctx;
  const scale = Number.isFinite(speedScale) && speedScale > 0 ? speedScale : 1;

  // 1. Stance. Crouching always succeeds; standing up only if there is head room.
  let stance = state.stance;
  if (input.crouch && stance === 'standing') {
    if (collider.setStance('crouching')) stance = 'crouching';
  } else if (!input.crouch && stance === 'crouching') {
    if (collider.setStance('standing')) stance = 'standing';
  }
  const crouchAmount = moveTowards(
    state.crouchAmount,
    stance === 'crouching' ? 1 : 0,
    movement.crouchTransitionSpeed * dt,
  );

  // 2. Timers (coyote time and jump buffer).
  let timeSinceGrounded = state.grounded ? 0 : state.timeSinceGrounded + dt;
  let jumpBufferTimer = input.jumpPressed ? movement.jumpBufferTime : Math.max(0, state.jumpBufferTimer - dt);

  // 3. Horizontal velocity: accelerate towards the wish velocity, decelerate without input.
  const wish = computeWishDirection(input.forward, input.right, input.yaw);
  const hasInput = wish.magnitude > 0;
  const targetSpeed = targetSpeedFor(stance, input.sprint, movement) * wish.magnitude * scale;
  const targetX = wish.x * targetSpeed;
  const targetZ = wish.z * targetSpeed;
  let horizontal: { x: number; z: number };
  if (state.grounded) {
    const rate = hasInput ? movement.groundAcceleration : movement.groundDeceleration;
    horizontal = moveTowards2(state.velocity.x, state.velocity.z, targetX, targetZ, rate * dt);
  } else if (hasInput) {
    horizontal = moveTowards2(state.velocity.x, state.velocity.z, targetX, targetZ, movement.airAcceleration * dt);
  } else {
    horizontal = { x: state.velocity.x, z: state.velocity.z }; // keep momentum in the air
  }

  // 4. Vertical velocity: jump or gravity.
  let vy = state.velocity.y;
  const canUseGround = state.grounded || timeSinceGrounded <= movement.coyoteTime;
  const jumped = canUseGround && jumpBufferTimer > 0 && vy <= ASCENDING_EPSILON;
  if (jumped) {
    // The jump tick moves without gravity, which with discrete integration overshoots the apex by
    // v0·dt/2 (measured 1.101 m for 1.05 m, BR-017). Removing half a tick of gravity cancels it.
    vy = jumpVelocityFor(movement.jumpHeight, physics.gravity) - physics.gravity * dt * 0.5;
    jumpBufferTimer = 0;
    timeSinceGrounded = movement.coyoteTime + dt; // coyote window is consumed
  } else if (state.grounded) {
    // No downward push while grounded: the collider's snap-to-ground keeps contact on slopes and stairs.
    // A constant push makes Rapier's KCC intermittently swallow horizontal movement (measured ~3.6% of
    // ticks on flat ground, see qlindi.md Q-006). Walking off a ledge starts gravity on the next tick.
    vy = 0;
  } else {
    vy = Math.max(vy - physics.gravity * dt, -movement.maxFallSpeed);
  }

  // 5. Collide.
  const result = collider.move({ x: horizontal.x * dt, y: vy * dt, z: horizontal.z * dt });

  // 6. Resolve velocity from what actually happened.
  const grounded = jumped ? false : result.grounded;
  if (result.hitWall && dt > 0) {
    // Velocity into a wall is removed; sliding along it is kept.
    horizontal = { x: result.appliedDelta.x / dt, z: result.appliedDelta.z / dt };
  }
  if (grounded && vy < 0) vy = 0;
  if (result.hitCeiling && vy > 0) vy = 0;

  return {
    position: result.position,
    velocity: { x: horizontal.x, y: vy, z: horizontal.z },
    grounded,
    stance,
    crouchAmount,
    timeSinceGrounded: grounded ? 0 : timeSinceGrounded,
    jumpBufferTimer,
    surface: grounded ? (result.surface ?? state.surface) : null,
  };
};

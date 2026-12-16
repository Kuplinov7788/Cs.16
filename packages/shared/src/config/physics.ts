import type { SurfaceMaterial } from '../types/map.ts';

/** Character capsule and Rapier kinematic character controller (KCC) parameters. */
export interface CharacterPhysicsConfig {
  /** Capsule radius, m. */
  readonly radius: number;
  /** Total capsule height while standing, m. */
  readonly standingHeight: number;
  /** Total capsule height while crouching, m. */
  readonly crouchingHeight: number;
  /** Eye height above the feet while standing, m. */
  readonly standingEyeHeight: number;
  /** Eye height above the feet while crouching, m. */
  readonly crouchingEyeHeight: number;
  /** KCC skin gap kept between the capsule and obstacles, m. */
  readonly skinWidth: number;
  /** Steepest slope the character can walk up, degrees. */
  readonly maxSlopeClimbAngleDeg: number;
  /** Slopes steeper than this make the character slide down, degrees. */
  readonly minSlopeSlideAngleDeg: number;
  /** Highest step climbed automatically (stairs), m. */
  readonly autostepMaxHeight: number;
  /** Minimum free width on top of a step for autostep, m. */
  readonly autostepMinWidth: number;
  /** Max distance the character is snapped down to stay on the ground (walking down stairs/slopes), m. */
  readonly snapToGroundDistance: number;
  /** Length of the downward ray used for surface detection, m. */
  readonly groundProbeDistance: number;
}

export interface SurfacePhysicsProperties {
  readonly friction: number;
  readonly restitution: number;
}

export interface PhysicsConfig {
  /** Gravity magnitude (positive number, applied along -Y), m/s². Shared by character movement and dynamic bodies. */
  readonly gravity: number;
  /** Fixed simulation rate, ticks per second. Same on client and server (D-006). */
  readonly tickRate: number;
  /** Max fixed steps per rendered frame (prevents a "spiral of death"). */
  readonly maxSubSteps: number;
  /** Max frame time fed to the accumulator, s (tab in background, debugger pause). */
  readonly maxFrameTime: number;
  readonly character: CharacterPhysicsConfig;
  /** Contact properties of static world geometry and projectiles per surface. */
  readonly surfaces: Readonly<Record<SurfaceMaterial, SurfacePhysicsProperties>>;
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsConfig = Object.freeze({
  gravity: 20,
  tickRate: 64,
  maxSubSteps: 8,
  maxFrameTime: 0.25,
  character: Object.freeze({
    radius: 0.35,
    standingHeight: 1.8,
    crouchingHeight: 1.2,
    standingEyeHeight: 1.62,
    crouchingEyeHeight: 1.02,
    skinWidth: 0.02,
    maxSlopeClimbAngleDeg: 46,
    minSlopeSlideAngleDeg: 30,
    autostepMaxHeight: 0.4,
    autostepMinWidth: 0.15,
    snapToGroundDistance: 0.3,
    groundProbeDistance: 0.3,
  }),
  surfaces: Object.freeze({
    sand: Object.freeze({ friction: 0.9, restitution: 0.15 }),
    concrete: Object.freeze({ friction: 0.7, restitution: 0.35 }),
    wood: Object.freeze({ friction: 0.6, restitution: 0.3 }),
    metal: Object.freeze({ friction: 0.4, restitution: 0.45 }),
  }),
});

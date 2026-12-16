import type { Vec3 } from '../math/vec3.ts';

/** Physical surface type: used for footstep sounds, grenade bounce and surface detection. */
export type SurfaceMaterial = 'sand' | 'concrete' | 'wood' | 'metal';

export const SURFACE_MATERIALS: readonly SurfaceMaterial[] = ['sand', 'concrete', 'wood', 'metal'];

/** Visual look of a solid (renderer picks texture/material). Independent of `surface`. */
export type SolidLook = 'sand' | 'plaster' | 'concrete' | 'woodCrate' | 'metalCrate' | 'stone';

/** Axis-aligned (optionally rotated) box solid. Pure data, shared by renderer, physics and server. */
export interface MapBox {
  readonly id: string;
  /** Centre of the box, metres. */
  readonly center: Vec3;
  /** Full size (not half extents), metres. */
  readonly size: Vec3;
  /** Euler rotation, radians, XYZ order. Omitted = no rotation. */
  readonly rotation?: Vec3;
  readonly surface: SurfaceMaterial;
  readonly look: SolidLook;
  /** Physics collider is created (default true). `false` = visual only (e.g. stair steps under a clip ramp). */
  readonly collision?: boolean;
  /** Rendered (default true). `false` = invisible clip brush (smooth stair ramp, map boundary). */
  readonly visible?: boolean;
}

export interface SpawnPoint {
  /** Feet position. */
  readonly position: Vec3;
  /** Facing direction, radians (0 = -Z). */
  readonly yaw: number;
}

/** Render-only hints. Ignored by physics/server. */
export interface MapEnvironment {
  readonly skyColor: string;
  readonly fogColor: string;
  readonly fogNear: number;
  readonly fogFar: number;
  /** Direction towards the sun (does not need to be normalised). */
  readonly sunDirection: Vec3;
  /** Half size of the square area covered by the sun's shadow camera, metres. */
  readonly shadowExtent: number;
}

/** Training target (dummy) placement and protection. */
export interface TargetSpawn {
  readonly id: string;
  /** Feet position. */
  readonly position: Vec3;
  /** Facing direction, radians (0 = -Z). */
  readonly yaw: number;
  /** Body armor points (kevlar vest) at every (re)spawn, 0 – `CombatConfig.maxArmor`. Default 0. */
  readonly armor?: number;
  /** Wears a helmet (protects the head while armor > 0). Default false; needs armor. */
  readonly helmet?: boolean;
}

export interface MapDefinition {
  readonly id: string;
  readonly name: string;
  readonly solids: readonly MapBox[];
  readonly spawns: readonly SpawnPoint[];
  /** If a player's feet fall below this height they are respawned (safety net). */
  readonly killY: number;
  readonly environment: MapEnvironment;
  /** Shooting targets for the training mode (optional). */
  readonly targets?: readonly TargetSpawn[];
}

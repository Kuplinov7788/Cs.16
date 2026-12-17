import type { Vec3 } from '../math/vec3.ts';
import type { Team } from './match.ts';

/** Physical surface type: used for footstep sounds, grenade bounce and surface detection. */
export type SurfaceMaterial = 'sand' | 'concrete' | 'wood' | 'metal';

export const SURFACE_MATERIALS: readonly SurfaceMaterial[] = ['sand', 'concrete', 'wood', 'metal'];

/**
 * Visual look of a solid (renderer picks texture/material). Independent of `surface`.
 * `adobe` — sun-dried mud brick (desert houses), `cloth` — striped market awning (TASK 014).
 * `whitewash` — lime-washed white wall, `roofTile` — terracotta roof tiles, `cobble` — cobblestone paving,
 * `shutter` — painted wooden shutter or door (coastal village, TASK 015).
 */
export type SolidLook =
  | 'sand'
  | 'plaster'
  | 'concrete'
  | 'woodCrate'
  | 'metalCrate'
  | 'stone'
  | 'adobe'
  | 'cloth'
  | 'whitewash'
  | 'roofTile'
  | 'cobble'
  | 'shutter';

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
  /**
   * The side that starts here (D-038). Omitted = either side (practice maps); a map with bombsites gives every spawn
   * a side, inside that side's buy zone (validator).
   */
  readonly team?: Team;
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

/**
 * Where the attackers may plant the bomb (D-035): an axis-aligned box. A player is on the site when the feet point
 * is inside it, so the box must reach a little below the floor.
 */
export interface Bombsite {
  /** Shown to players ("A", "B"). */
  readonly id: string;
  readonly center: Vec3;
  /** Full size, metres. */
  readonly size: Vec3;
}

/**
 * Where a side may buy (D-037): an axis-aligned box around its spawn, checked against the feet like a bombsite.
 */
export interface BuyZone {
  readonly team: Team;
  readonly center: Vec3;
  /** Full size, metres. */
  readonly size: Vec3;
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
  /** Bomb sites (rounds with the bomb need at least one). */
  readonly bombsites?: readonly Bombsite[];
  /** Buy zones (rounds with the economy, D-037). */
  readonly buyZones?: readonly BuyZone[];
}

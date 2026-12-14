import type { Quat, SurfaceMaterial, Vec3 } from '@tactical/shared';

export interface RaycastOptions {
  /** Interaction groups of the query. Default: `CollisionGroups.bulletQuery`. */
  readonly groups?: number;
  /** Collider handle to ignore (e.g. the shooter's own capsule). */
  readonly excludeColliderHandle?: number;
  /** Include sensor colliders (default false). */
  readonly includeSensors?: boolean;
}

export interface RaycastHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
  readonly colliderHandle: number;
  readonly surface: SurfaceMaterial | null;
}

export interface ProjectileOptions {
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly radius: number;
  /** Bounciness override; default: surface-based combine with the world. */
  readonly restitution?: number;
  readonly friction?: number;
  readonly linearDamping?: number;
  readonly angularDamping?: number;
  readonly density?: number;
}

/** Handle to a dynamic thrown object (grenade, dropped bomb). */
export interface ProjectileHandle {
  readonly colliderHandle: number;
  position(): Vec3;
  velocity(): Vec3;
  isSleeping(): boolean;
  dispose(): void;
}

export interface SensorBoxOptions {
  readonly center: Vec3;
  readonly halfExtents: Vec3;
  readonly rotation?: Quat;
}

/** Trigger volume (bomb site, buy zone, spawn zone). Does not block movement. */
export interface SensorZone {
  readonly colliderHandle: number;
  containsPoint(point: Vec3): boolean;
  dispose(): void;
}

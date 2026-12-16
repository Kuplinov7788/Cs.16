import type { HitZone, Quat, SurfaceMaterial, Vec3 } from '@tactical/shared';

export interface RaycastOptions {
  /** Interaction groups of the query. Default: `CollisionGroups.bulletQuery`. */
  readonly groups?: number;
  /** Collider handle to ignore (e.g. the shooter's own capsule). */
  readonly excludeColliderHandle?: number;
  /** Include sensor colliders (default false). */
  readonly includeSensors?: boolean;
  /** Hitboxes owned by this id are passed through (the shooter's own body). */
  readonly ignoreTargetId?: string;
}

export interface RaycastHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
  readonly colliderHandle: number;
  readonly surface: SurfaceMaterial | null;
  /** Owner id of a hitbox (see `PhysicsWorld.createHitbox`), null for other colliders. */
  readonly targetId: string | null;
  /** Body zone of a hitbox, null for other colliders. */
  readonly zone: HitZone | null;
}

export interface BoxColliderOptions {
  readonly center: Vec3;
  readonly halfExtents: Vec3;
  readonly rotation?: Quat;
}

export interface HitboxOptions extends BoxColliderOptions {
  /** Id reported by bullet hits on this box (player id, target id). */
  readonly targetId: string;
  /** Body zone reported by bullet hits on this box (damage multiplier, armor coverage). */
  readonly zone: HitZone;
}

/** Damage hitbox: only bullet rays (and later explosions) see it; it never blocks movement. */
export interface HitboxHandle {
  readonly colliderHandle: number;
  readonly targetId: string;
  readonly zone: HitZone;
  readonly enabled: boolean;
  /**
   * A disabled hitbox (dead body) is skipped by rays at once; other scene queries stop seeing it after the
   * next `step()` / `refreshQueries()`.
   */
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

/** Static box that blocks players only (see `CollisionGroups.playerClip`). */
export interface PlayerClipHandle {
  readonly colliderHandle: number;
  dispose(): void;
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

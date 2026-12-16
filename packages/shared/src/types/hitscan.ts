import type { Vec3 } from '../math/vec3.ts';
import type { HitZone } from './combat.ts';
import type { SurfaceMaterial } from './map.ts';

/** Result of one bullet ray. */
export interface BulletHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
  /** Surface of the world geometry that was hit (null for targets/hitboxes). */
  readonly surface: SurfaceMaterial | null;
  /** Id of the target/hitbox owner that was hit, or null for world geometry. */
  readonly targetId: string | null;
  /** Body zone of the hitbox that was hit, or null for world geometry. */
  readonly zone: HitZone | null;
}

/**
 * What game-logic needs from the physics engine to resolve hitscan shots (dependency inversion, like
 * `CharacterCollider`): game-physics implements it with Rapier, tests with a fake.
 */
export interface HitscanWorld {
  /**
   * Closest hit of a bullet ray (world geometry and enabled hitboxes, never movement capsules).
   * Hitboxes owned by `ignoreTargetId` (the shooter) are passed through.
   */
  castBullet(origin: Vec3, direction: Vec3, maxDistance: number, ignoreTargetId?: string): BulletHit | null;
}

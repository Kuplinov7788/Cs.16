import type { Vec3 } from '../math/vec3';
import type { SurfaceMaterial } from './map';

/** Result of one bullet ray. */
export interface BulletHit {
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
  /** Surface of the world geometry that was hit (null for targets/hitboxes). */
  readonly surface: SurfaceMaterial | null;
  /** Id of the target/hitbox owner that was hit, or null for world geometry. */
  readonly targetId: string | null;
}

/**
 * What game-logic needs from the physics engine to resolve hitscan shots (dependency inversion, like
 * `CharacterCollider`): game-physics implements it with Rapier, tests with a fake.
 */
export interface HitscanWorld {
  /** Closest hit of a bullet ray (world geometry and hitboxes, never movement capsules). */
  castBullet(origin: Vec3, direction: Vec3, maxDistance: number): BulletHit | null;
}

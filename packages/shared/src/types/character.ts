import type { Vec3 } from '../math/vec3.ts';
import type { SurfaceMaterial } from './map.ts';
import type { Stance } from './player.ts';

export interface CharacterMoveResult {
  /** Feet position after the move. */
  readonly position: Vec3;
  /** Translation actually applied (after collisions). */
  readonly appliedDelta: Vec3;
  readonly grounded: boolean;
  readonly hitCeiling: boolean;
  readonly hitWall: boolean;
  /** Surface under the feet when grounded and detected. */
  readonly surface: SurfaceMaterial | null;
}

/**
 * Collision backend for a character. `game-logic` depends only on this interface
 * (dependency inversion); `game-physics` implements it with Rapier, tests use a fake.
 */
export interface CharacterCollider {
  getFeetPosition(): Vec3;
  /** Moves the character by `desiredDelta` resolving collisions. */
  move(desiredDelta: Vec3): CharacterMoveResult;
  /** True if there is room for the standing shape at the current position. */
  canStand(): boolean;
  /** Changes the collision shape. Returns false (and keeps the stance) if standing up is blocked. */
  setStance(stance: Stance): boolean;
  getStance(): Stance;
  /** Instantly moves the character (respawn). */
  teleport(feet: Vec3): void;
}

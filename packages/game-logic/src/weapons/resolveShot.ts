import type { BulletHit, HitscanWorld } from '@tactical/shared';
import type { ShotRequest } from './stepWeapons';

export interface ShotResult {
  readonly shot: ShotRequest;
  /** Closest hit within range, or null if the bullet hit nothing. */
  readonly hit: BulletHit | null;
  /** Damage dealt to a target (0 for world geometry or a miss). Hitbox/armor modifiers: TASK 007. */
  readonly damage: number;
}

/** Damage after distance falloff (`falloffPer10m` per 10 m), rounded, at least 1. */
export const damageAtDistance = (damage: number, falloffPer10m: number, distance: number): number =>
  Math.max(1, Math.round(damage * falloffPer10m ** (Math.max(0, distance) / 10)));

/** Traces one bullet against the world (hitscan). */
export const resolveShot = (shot: ShotRequest, world: HitscanWorld): ShotResult => {
  const hit = world.castBullet(shot.origin, shot.direction, shot.rangeMeters);
  const damage = hit?.targetId ? damageAtDistance(shot.damage, shot.falloffPer10m, hit.distance) : 0;
  return { shot, hit, damage };
};

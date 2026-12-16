import { DEFAULT_COMBAT_CONFIG, type BulletHit, type CombatConfig, type HitscanWorld } from '@tactical/shared';
import type { MeleeStrike, ShotRequest } from './stepWeapons.ts';

export interface ShotResult {
  readonly shot: ShotRequest;
  /** Closest hit within range, or null if the bullet hit nothing. */
  readonly hit: BulletHit | null;
  /**
   * Damage to the body that was hit, after distance falloff and the hit-zone multiplier and before armor
   * (`applyDamage` takes it from here). 0 for world geometry or a miss. Not rounded.
   */
  readonly damage: number;
}

export interface ResolveShotOptions {
  readonly combat?: CombatConfig;
  /** Owner id of the shooter's own hitboxes: the bullet passes through them. */
  readonly ignoreTargetId?: string;
}

/** Damage after distance falloff: `falloffPer10m` per 10 m (not rounded). */
export const damageAtDistance = (damage: number, falloffPer10m: number, distance: number): number =>
  damage * falloffPer10m ** (Math.max(0, distance) / 10);

/** Traces one bullet against the world (hitscan) and scales its damage by the hit zone (D-029). */
export const resolveShot = (shot: ShotRequest, world: HitscanWorld, options: ResolveShotOptions = {}): ShotResult => {
  const hit = world.castBullet(shot.origin, shot.direction, shot.rangeMeters, options.ignoreTargetId);
  if (!hit?.targetId) return { shot, hit, damage: 0 };
  const combat = options.combat ?? DEFAULT_COMBAT_CONFIG;
  const multiplier = hit.zone ? combat.zoneMultipliers[hit.zone] : 1;
  return { shot, hit, damage: damageAtDistance(shot.damage, shot.falloffPer10m, hit.distance) * multiplier };
};

export interface StrikeResult {
  readonly strike: MeleeStrike;
  readonly hit: BulletHit | null;
  /** The strike's fixed damage if it hit a body (no falloff, no hit-zone multiplier: D-030), else 0. */
  readonly damage: number;
}

/** Traces one melee strike: a short ray from the eye; armor still applies by the zone that was hit. */
export const resolveStrike = (strike: MeleeStrike, world: HitscanWorld, options: ResolveShotOptions = {}): StrikeResult => {
  const hit = world.castBullet(strike.origin, strike.direction, strike.rangeMeters, options.ignoreTargetId);
  return { strike, hit, damage: hit?.targetId ? strike.damage : 0 };
};

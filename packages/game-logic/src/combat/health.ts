import { DEFAULT_COMBAT_CONFIG, clamp, type CombatConfig, type HitZone } from '@tactical/shared';

/** Health and protection of one damageable body (player, bot, training target). Plain, serialisable data. */
export interface HealthState {
  /** Integer health points; 0 = dead. */
  readonly health: number;
  /** Integer body armor points (kevlar vest). */
  readonly armor: number;
  /** Helmet: protects the head while `armor` > 0. */
  readonly helmet: boolean;
}

/** Full health with the given protection (armor is rounded and clamped to `maxArmor`). */
export const createHealthState = (config: CombatConfig = DEFAULT_COMBAT_CONFIG, armor = 0, helmet = false): HealthState => ({
  health: config.maxHealth,
  armor: clamp(Math.round(armor), 0, config.maxArmor),
  helmet,
});

export const isAlive = (state: HealthState): boolean => state.health > 0;

/** True if a hit on `zone` is reduced by armor (body armor for the torso, armor + helmet for the head). */
export const isZoneProtected = (state: HealthState, zone: HitZone, config: CombatConfig = DEFAULT_COMBAT_CONFIG): boolean => {
  const coverage = config.zoneCoverage[zone];
  return state.armor > 0 && (coverage === 'body' || (coverage === 'helmet' && state.helmet));
};

export interface DamageInput {
  /** Damage after distance falloff and the zone multiplier, before armor (see `resolveShot`). */
  readonly damage: number;
  readonly zone: HitZone;
  /** Weapon's share of damage that goes through armor, (0, 1]. */
  readonly armorPenetration: number;
}

export interface DamageResult {
  readonly state: HealthState;
  /** Health actually removed (never more than the health that was left). */
  readonly healthDamage: number;
  /** Armor points actually removed. */
  readonly armorDamage: number;
  /** True if this hit took the last health point. */
  readonly killed: boolean;
}

/**
 * Applies one hit (D-029). Unprotected zone: all damage goes to health. Protected zone: `armorPenetration`
 * of it goes to health, the rest is absorbed and costs `armorPerAbsorbedDamage` armor points per point
 * (rounded, at least 1); if the armor runs out it absorbs only what its remaining points pay for. Every hit removes
 * at least 1 health. Hits on a dead body change nothing. Pure: runs on the client and on the server.
 */
export const applyDamage = (
  state: HealthState,
  hit: DamageInput,
  config: CombatConfig = DEFAULT_COMBAT_CONFIG,
): DamageResult => {
  if (state.health <= 0 || !(hit.damage > 0)) return { state, healthDamage: 0, armorDamage: 0, killed: false };
  let toHealth = hit.damage;
  let armorLost = 0;
  if (isZoneProtected(state, hit.zone, config)) {
    const absorbed = hit.damage * (1 - clamp(hit.armorPenetration, 0, 1));
    const cost = absorbed * config.armorPerAbsorbedDamage;
    if (cost <= state.armor) {
      toHealth = hit.damage - absorbed;
      armorLost = cost;
    } else {
      toHealth = hit.damage - state.armor / config.armorPerAbsorbedDamage;
      armorLost = state.armor;
    }
  }
  const healthDamage = Math.min(state.health, Math.max(1, Math.round(toHealth)));
  // Every absorbed hit wears the armor by at least one point, even one that absorbs less than a point.
  const armorDamage = Math.min(state.armor, armorLost > 0 ? Math.max(1, Math.round(armorLost)) : 0);
  const health = state.health - healthDamage;
  return {
    state: { health, armor: state.armor - armorDamage, helmet: state.helmet },
    healthDamage,
    armorDamage,
    killed: health === 0,
  };
};

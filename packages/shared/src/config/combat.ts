import { HIT_ZONES, type HitZone } from '../types/combat.ts';

/** What protects a body zone: body armor (kevlar vest), the helmet, or nothing. */
export type ArmorCoverage = 'body' | 'helmet' | 'none';

/**
 * Damage model (D-029). A bullet's damage after distance falloff is multiplied by the zone multiplier.
 * If the zone is protected, only `armorPenetration` of it (a weapon property) reaches health; the rest is
 * absorbed by the armor, which loses `armorPerAbsorbedDamage` points per absorbed point. When the armor
 * runs out mid-hit, the part it could not absorb goes to health.
 */
export interface CombatConfig {
  readonly maxHealth: number;
  readonly maxArmor: number;
  readonly zoneMultipliers: Readonly<Record<HitZone, number>>;
  readonly zoneCoverage: Readonly<Record<HitZone, ArmorCoverage>>;
  readonly armorPerAbsorbedDamage: number;
}

/** Original tuning for this game (D-009, D-029). */
export const DEFAULT_COMBAT_CONFIG: CombatConfig = Object.freeze({
  maxHealth: 100,
  maxArmor: 100,
  zoneMultipliers: Object.freeze({ head: 4, chest: 1, stomach: 1.25, legs: 0.75 }),
  zoneCoverage: Object.freeze({ head: 'helmet', chest: 'body', stomach: 'body', legs: 'none' } as const),
  armorPerAbsorbedDamage: 0.5,
});

/** Returns a list of problems (empty = valid). */
export const validateCombatConfig = (c: CombatConfig): string[] => {
  const problems: string[] = [];
  if (!(c.maxHealth > 0) || !Number.isInteger(c.maxHealth)) problems.push('maxHealth must be a positive integer');
  if (!(c.maxArmor >= 0) || !Number.isInteger(c.maxArmor)) problems.push('maxArmor must be a non-negative integer');
  if (!(c.armorPerAbsorbedDamage > 0) || !Number.isFinite(c.armorPerAbsorbedDamage)) {
    problems.push('armorPerAbsorbedDamage must be > 0');
  }
  for (const zone of HIT_ZONES) {
    const m = c.zoneMultipliers[zone];
    if (!(m > 0) || !Number.isFinite(m)) problems.push(`zoneMultipliers.${zone} must be > 0`);
    if (!['body', 'helmet', 'none'].includes(c.zoneCoverage[zone])) problems.push(`zoneCoverage.${zone} is invalid`);
  }
  return problems;
};

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_TARGET_CONFIG,
  HIT_ZONES,
  WEAPON_IDS,
  WEAPONS,
  isHitZone,
  validateCombatConfig,
  validateWeaponDefinition,
  validateZoneBoxes,
  zoneBoxesOverlap,
  type ZoneBox,
  isGrenade,
} from '@tactical/shared';

describe('combat config (D-029)', () => {
  it('the default config is valid', () => {
    expect(validateCombatConfig(DEFAULT_COMBAT_CONFIG)).toEqual([]);
  });

  it('the head is the most dangerous zone, the legs the least; legs are never armored', () => {
    const m = DEFAULT_COMBAT_CONFIG.zoneMultipliers;
    expect(Math.max(...HIT_ZONES.map((z) => m[z]))).toBe(m.head);
    expect(Math.min(...HIT_ZONES.map((z) => m[z]))).toBe(m.legs);
    expect(DEFAULT_COMBAT_CONFIG.zoneCoverage).toEqual({ head: 'helmet', chest: 'body', stomach: 'body', legs: 'none' });
  });

  it('the validator reports broken values', () => {
    const broken = {
      ...DEFAULT_COMBAT_CONFIG,
      maxHealth: 0,
      armorPerAbsorbedDamage: -1,
      zoneMultipliers: { ...DEFAULT_COMBAT_CONFIG.zoneMultipliers, head: Number.NaN },
    };
    expect(validateCombatConfig(broken)).toHaveLength(3);
  });

  it('every damaging weapon penetrates armor partly (flash and smoke deal no damage); a broken value is reported', () => {
    for (const id of WEAPON_IDS) {
      const w = WEAPONS[id];
      if (isGrenade(w) && !w.explosion) continue;
      expect(WEAPONS[id].armorPenetration).toBeGreaterThan(0);
      expect(WEAPONS[id].armorPenetration).toBeLessThan(1);
    }
    expect(validateWeaponDefinition({ ...WEAPONS.qalqon_p9, armorPenetration: 0 })).toEqual([
      'qalqon_p9: armorPenetration must be in (0, 1]',
    ]);
  });

  it('isHitZone', () => {
    expect(isHitZone('head')).toBe(true);
    expect(isHitZone('arm')).toBe(false);
  });
});

describe('target hitbox layout', () => {
  const layout = DEFAULT_TARGET_CONFIG.hitboxes;

  it('is valid: no overlaps, every zone present', () => {
    expect(validateZoneBoxes(layout)).toEqual([]);
    expect(new Set(layout.map((b) => b.zone))).toEqual(new Set(HIT_ZONES));
  });

  it('boxes are stacked bottom to top without gaps (legs → stomach → chest → neck → head), up to the dummy height', () => {
    const sorted = [...layout].sort((a, b) => a.center.y - b.center.y);
    expect(sorted.map((b) => b.zone)).toEqual(['legs', 'stomach', 'chest', 'head', 'head']);
    for (let i = 1; i < sorted.length; i++) {
      const below = sorted[i - 1]!;
      const above = sorted[i]!;
      expect(above.center.y - above.halfExtents.y).toBeCloseTo(below.center.y + below.halfExtents.y, 9);
    }
    const top = sorted.at(-1)!;
    expect(top.center.y + top.halfExtents.y).toBeCloseTo(DEFAULT_TARGET_CONFIG.height, 9);
  });

  it('the validator catches overlaps, bad sizes and a missing head', () => {
    const a: ZoneBox = { zone: 'chest', center: { x: 0, y: 1, z: 0 }, halfExtents: { x: 0.2, y: 0.2, z: 0.2 } };
    const touching: ZoneBox = { ...a, center: { x: 0, y: 1.4, z: 0 } };
    const overlapping: ZoneBox = { ...a, center: { x: 0, y: 1.3, z: 0 } };
    expect(zoneBoxesOverlap(a, touching)).toBe(false);
    expect(zoneBoxesOverlap(a, overlapping)).toBe(true);
    const problems = validateZoneBoxes([a, overlapping, { ...a, center: { x: 5, y: 0, z: 0 }, halfExtents: { x: 0, y: 1, z: 1 } }]);
    expect(problems).toEqual([
      'hitboxes #0 (chest) and #1 (chest) overlap',
      'hitbox #2 (chest) must have a finite center and positive half extents',
      'no head hitbox',
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_COMBAT_CONFIG, HIT_ZONES, WEAPONS } from '@tactical/shared';
import { applyDamage, createHealthState, damageAtDistance, isAlive, isZoneProtected, type HealthState } from '../src/index.ts';

const C = DEFAULT_COMBAT_CONFIG;
const bare = (): HealthState => createHealthState(C);
const vest = (armor = 100): HealthState => createHealthState(C, armor, false);
const vestAndHelmet = (armor = 100): HealthState => createHealthState(C, armor, true);

describe('createHealthState', () => {
  it('starts at full health; armor is rounded and clamped', () => {
    expect(bare()).toEqual({ health: 100, armor: 0, helmet: false });
    expect(createHealthState(C, 150, true)).toEqual({ health: 100, armor: 100, helmet: true });
    expect(createHealthState(C, -5).armor).toBe(0);
    expect(createHealthState(C, 12.6).armor).toBe(13);
    expect(isAlive(bare())).toBe(true);
  });
});

describe('applyDamage (D-029)', () => {
  it('without armor all damage goes to health', () => {
    const r = applyDamage(bare(), { damage: 30, zone: 'chest', armorPenetration: 0.77 });
    expect(r).toEqual({ state: { health: 70, armor: 0, helmet: false }, healthDamage: 30, armorDamage: 0, killed: false });
  });

  it('body armor lets `armorPenetration` through and pays half a point per absorbed point', () => {
    // 30 × 0.77 = 23.1 → 23 health; absorbed 6.9 × 0.5 = 3.45 → 3 armor.
    const r = applyDamage(vest(), { damage: 30, zone: 'chest', armorPenetration: 0.77 });
    expect(r.state).toEqual({ health: 77, armor: 97, helmet: false });
    expect(r).toMatchObject({ healthDamage: 23, armorDamage: 3, killed: false });
    expect(applyDamage(vest(), { damage: 30, zone: 'stomach', armorPenetration: 0.77 }).healthDamage).toBe(23);
  });

  it('the head needs a helmet: a vest alone does not protect it', () => {
    const noHelmet = applyDamage(vest(), { damage: 114.7, zone: 'head', armorPenetration: 0.77 });
    expect(noHelmet).toMatchObject({ healthDamage: 100, armorDamage: 0, killed: true });
    expect(noHelmet.state.health).toBe(0);
    // With a helmet: 114.7 × 0.77 = 88.3 → 88; absorbed 26.4 × 0.5 = 13.2 → 13.
    const helmet = applyDamage(vestAndHelmet(), { damage: 114.7, zone: 'head', armorPenetration: 0.77 });
    expect(helmet.state).toEqual({ health: 12, armor: 87, helmet: true });
    expect(helmet.killed).toBe(false);
  });

  it('legs are never protected', () => {
    const r = applyDamage(vestAndHelmet(), { damage: 24, zone: 'legs', armorPenetration: 0.5 });
    expect(r).toMatchObject({ healthDamage: 24, armorDamage: 0 });
    expect(r.state.armor).toBe(100);
  });

  it('a helmet without armor points does not protect', () => {
    const s: HealthState = { health: 100, armor: 0, helmet: true };
    expect(isZoneProtected(s, 'head', C)).toBe(false);
    expect(applyDamage(s, { damage: 50, zone: 'head', armorPenetration: 0.5 }).healthDamage).toBe(50);
  });

  it('armor that runs out mid-hit absorbs only what its points pay for', () => {
    // Absorb 20 would cost 10 points; only 2 left → absorbs 4, health takes 36.
    const r = applyDamage(vest(2), { damage: 40, zone: 'chest', armorPenetration: 0.5 });
    expect(r.state).toEqual({ health: 64, armor: 0, helmet: false });
    expect(r).toMatchObject({ healthDamage: 36, armorDamage: 2 });
  });

  it('damage beyond the remaining health is not counted; the killing hit reports `killed` once', () => {
    const low: HealthState = { health: 10, armor: 0, helmet: false };
    const kill = applyDamage(low, { damage: 50, zone: 'chest', armorPenetration: 1 });
    expect(kill).toMatchObject({ healthDamage: 10, killed: true });
    const again = applyDamage(kill.state, { damage: 50, zone: 'chest', armorPenetration: 1 });
    expect(again).toEqual({ state: kill.state, healthDamage: 0, armorDamage: 0, killed: false });
  });

  it('a tiny absorbed hit still costs 1 armor point; penetration outside [0, 1] is clamped', () => {
    // 1 damage, 77 % through: absorbs 0.23 → costs 0.115 points, rounded up to the minimum of 1.
    expect(applyDamage(vest(), { damage: 1, zone: 'chest', armorPenetration: 0.77 }).armorDamage).toBe(1);
    const over = applyDamage(vest(50), { damage: 30, zone: 'chest', armorPenetration: 1.5 });
    expect(over).toMatchObject({ healthDamage: 30, armorDamage: 0 });
    expect(over.state.armor).toBe(50); // never gives armor back
    const under = applyDamage(vest(), { damage: 30, zone: 'chest', armorPenetration: -1 });
    expect(under.healthDamage).toBe(1); // fully absorbed, but every hit removes at least 1 health
    expect(under.armorDamage).toBe(15);
  });

  it('every real hit removes at least 1 health; zero damage is not a hit', () => {
    expect(applyDamage(bare(), { damage: 0.3, zone: 'legs', armorPenetration: 1 }).healthDamage).toBe(1);
    expect(applyDamage(bare(), { damage: 0, zone: 'legs', armorPenetration: 1 }).healthDamage).toBe(0);
  });

  it('invariants over many hits: health and armor never negative, armor never makes a hit worse', () => {
    let s = vestAndHelmet();
    for (let i = 0; i < 200 && isAlive(s); i++) {
      const zone = HIT_ZONES[i % HIT_ZONES.length]!;
      const damage = 1 + ((i * 37) % 90);
      const pen = 0.3 + ((i * 13) % 70) / 100;
      const unprotected = applyDamage({ ...s, armor: 0 }, { damage, zone, armorPenetration: pen });
      const r = applyDamage(s, { damage, zone, armorPenetration: pen });
      expect(r.healthDamage).toBeLessThanOrEqual(unprotected.healthDamage);
      expect(r.state.health).toBeGreaterThanOrEqual(0);
      expect(r.state.armor).toBeGreaterThanOrEqual(0);
      expect(r.state.health + r.healthDamage).toBe(s.health);
      expect(r.state.armor + r.armorDamage).toBe(s.armor);
      s = r.state;
    }
    expect(isAlive(s)).toBe(false);
  });

  it('tuning: the rifle kills an unarmored target with one headshot at 36 m, but not a helmeted one', () => {
    const rifle = WEAPONS.lochin_ar7;
    const head = damageAtDistance(rifle.damage, rifle.falloffPer10m, 36) * C.zoneMultipliers.head;
    expect(applyDamage(bare(), { damage: head, zone: 'head', armorPenetration: rifle.armorPenetration }).killed).toBe(true);
    expect(applyDamage(vestAndHelmet(), { damage: head, zone: 'head', armorPenetration: rifle.armorPenetration }).killed).toBe(false);
  });
});

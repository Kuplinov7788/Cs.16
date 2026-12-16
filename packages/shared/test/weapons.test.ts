import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEY_BINDINGS,
  EMPTY_WEAPON_INPUT,
  ROUNDS_BOMB,
  TRAINING_LOADOUT,
  TRAINING_GRENADES,
  TRAINING_PRIMARIES,
  WEAPON_IDS,
  WEAPONS,
  isBomb,
  isFirearm,
  isGrenade,
  isTrainingPrimary,
  isWeaponId,
  isWeaponSlot,
  mouseButtonCode,
  trainingLoadout,
  validateWeaponDefinition,
  type WeaponDefinition,
} from '@tactical/shared';

describe('weapon catalogue', () => {
  it('every weapon definition is valid and keyed by its own id', () => {
    for (const id of WEAPON_IDS) {
      expect(validateWeaponDefinition(WEAPONS[id]), id).toEqual([]);
      expect(WEAPONS[id].id).toBe(id);
    }
  });

  it('the validator reports broken values', () => {
    const broken = { ...WEAPONS.lochin_ar7, magazineSize: 0, falloffPer10m: 1.5, recoil: { ...WEAPONS.lochin_ar7.recoil, loopFrom: 99 } };
    expect(validateWeaponDefinition(broken).length).toBe(3);
  });

  it('the validator checks the scope and melee strikes (TASK 008)', () => {
    const sniper = WEAPONS.burgut_sr1;
    const badScope = { ...sniper, scope: { ...sniper.scope, fovLevels: [15, 40], scopedSpeedMultiplier: 0 } };
    expect(validateWeaponDefinition(badScope)).toEqual([
      'burgut_sr1: scope.fovLevels must zoom in step by step',
      'burgut_sr1: scope.scopedSpeedMultiplier must be in (0, 1]',
    ]);
    const knife = WEAPONS.tig_knife;
    const badKnife: WeaponDefinition = { ...knife, heavy: { ...knife.heavy, rangeMeters: 0 }, armorPenetration: 2 };
    expect(validateWeaponDefinition(badKnife)).toEqual([
      'tig_knife: armorPenetration must be in (0, 1]',
      'tig_knife: heavy.rangeMeters must be > 0',
    ]);
  });

  it('training loadouts: one weapon per slot, a primary of choice, pistol and knife', () => {
    for (const primary of TRAINING_PRIMARIES) {
      const loadout = trainingLoadout(primary);
      const slots = loadout.filter((id) => !isGrenade(WEAPONS[id])).map((id) => WEAPONS[id].slot);
      expect(new Set(slots).size).toBe(slots.length);
      expect(loadout).toEqual([primary, 'qalqon_p9', 'tig_knife', ...TRAINING_GRENADES]);
      expect(WEAPONS[primary].slot).toBe(1);
    }
    expect(TRAINING_LOADOUT).toEqual(trainingLoadout('lochin_ar7'));
    expect(isTrainingPrimary('burgut_sr1')).toBe(true);
    expect(isTrainingPrimary('qalqon_p9')).toBe(false);
  });

  it('the sniper rifle: bolt action, scope with two levels, wild without the scope; the knife is melee', () => {
    const sniper = WEAPONS.burgut_sr1;
    expect(isFirearm(sniper) && sniper.fireMode).toBe('semi');
    expect(sniper.scope.fovLevels.length).toBe(2);
    expect(sniper.scope.unscopedSpreadDeg).toBeGreaterThan(10 * sniper.spread.baseDeg);
    expect(isFirearm(WEAPONS.tig_knife)).toBe(false);
    expect(WEAPONS.tig_knife.heavy.damage).toBeGreaterThan(WEAPONS.tig_knife.light.damage);
  });

  it('weapons slow the player down, the pistol less than the rifle', () => {
    expect(WEAPONS.qalqon_p9.moveSpeedMultiplier).toBeGreaterThan(WEAPONS.lochin_ar7.moveSpeedMultiplier);
    for (const id of WEAPON_IDS) expect(WEAPONS[id].moveSpeedMultiplier).toBeLessThanOrEqual(1);
  });

  it('type guards', () => {
    expect(isWeaponId('lochin_ar7')).toBe(true);
    expect(isWeaponId('ak47')).toBe(false);
    expect(isWeaponSlot(3)).toBe(true);
    expect(isWeaponSlot(6)).toBe(false);
    expect(EMPTY_WEAPON_INPUT.selectSlot).toBeNull();
  });

  it('grenades (TASK 009): slot 4, one config section per effect, the validator catches mistakes', () => {
    for (const id of TRAINING_GRENADES) {
      const g = WEAPONS[id];
      expect(isGrenade(g) && g.slot).toBe(4);
    }
    expect(WEAPONS.guldurak_he.explosion.radius).toBeGreaterThan(3);
    expect(WEAPONS.chaqin_fb.maxCarry).toBe(2);
    expect(WEAPONS.tuman_sg.detonation.kind).toBe('rest');
    const he = WEAPONS.guldurak_he;
    const broken: WeaponDefinition = { ...he, explosion: undefined, lobSpeed: 20, detonation: { kind: 'timer', seconds: 0 } };
    expect(validateWeaponDefinition(broken)).toEqual([
      'guldurak_he: lobSpeed must be below throwSpeed',
      'guldurak_he: detonation.seconds must be > 0',
      "guldurak_he: effect 'explosive' needs its config section",
    ]);
    const smoke = WEAPONS.tuman_sg;
    const badSmoke: WeaponDefinition = { ...smoke, detonation: { kind: 'rest', minSeconds: 3, maxSeconds: 2, restSpeed: 0.4 } };
    expect(validateWeaponDefinition(badSmoke)).toEqual(['tuman_sg: detonation needs 0 <= minSeconds < maxSeconds and restSpeed > 0']);
  });

  it('the bomb (D-035): slot 5, not in the training loadout, the validator catches mistakes', () => {
    const bomb = WEAPONS[ROUNDS_BOMB];
    expect(isBomb(bomb) && bomb.slot).toBe(5);
    expect(isGrenade(bomb) || isFirearm(bomb)).toBe(false);
    expect(TRAINING_LOADOUT).not.toContain(ROUNDS_BOMB);
    expect(bomb.kitDefuseSeconds).toBeLessThan(bomb.defuseSeconds);
    const broken: WeaponDefinition = { ...bomb, slot: 4, plantSeconds: 0, kitDefuseSeconds: 12, dropSpeed: -1 };
    expect(validateWeaponDefinition(broken)).toEqual([
      'zilzila_z1: plantSeconds must be > 0',
      'zilzila_z1: kitDefuseSeconds must be below defuseSeconds',
      'zilzila_z1: pickupDelaySeconds and dropSpeed must be >= 0',
      'zilzila_z1: the bomb belongs in slot 5',
    ]);
  });

  it('fire is bound to the left mouse button, the scope to the right one, slots to the digit row', () => {
    expect(DEFAULT_KEY_BINDINGS.attack).toContain(mouseButtonCode(0));
    expect(DEFAULT_KEY_BINDINGS.attack2).toEqual([mouseButtonCode(2)]);
    expect(EMPTY_WEAPON_INPUT.attack2Pressed).toBe(false);
    expect(DEFAULT_KEY_BINDINGS.slot1).toEqual(['Digit1']);
    expect(DEFAULT_KEY_BINDINGS.reload).toEqual(['KeyR']);
    expect(DEFAULT_KEY_BINDINGS.slot5).toEqual(['Digit5']);
    expect(DEFAULT_KEY_BINDINGS.drop).toEqual(['KeyG']);
    expect(EMPTY_WEAPON_INPUT.dropPressed).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEY_BINDINGS,
  EMPTY_WEAPON_INPUT,
  FIREARM_CATEGORIES,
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
    // Every slot-1 firearm can be tried in training, the first is the default (D-042).
    const primaries = WEAPON_IDS.filter((id) => WEAPONS[id].kind === 'firearm' && WEAPONS[id].slot === 1);
    expect([...TRAINING_PRIMARIES].sort()).toEqual([...primaries].sort());
    expect(TRAINING_PRIMARIES[0]).toBe('lochin_ar7');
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

  it('the full arsenal (D-042): every firearm category, pistols in slot 2, the rest of the guns in slot 1', () => {
    const firearms = WEAPON_IDS.map((id) => WEAPONS[id]).filter(isFirearm);
    expect(new Set(firearms.map((w) => w.category))).toEqual(new Set(FIREARM_CATEGORIES));
    for (const w of firearms) expect(w.slot, w.id).toBe(w.category === 'pistol' ? 2 : 1);
    expect(firearms.length).toBe(11);
    // Every gun is bought (the start pistol too); names are unique.
    for (const w of firearms) expect(w.price, w.id).toBeGreaterThan(0);
    expect(new Set(WEAPON_IDS.map((id) => WEAPONS[id].name)).size).toBe(WEAPON_IDS.length);
  });

  it('team rifles (D-042): the attackers buy Lochin AR-7, the defenders Sunqor M-4; the rest is for both', () => {
    expect(WEAPONS.lochin_ar7.team).toBe('attack');
    expect(WEAPONS.sunqor_m4.team).toBe('defense');
    const teamOnly = WEAPON_IDS.filter((id) => (WEAPONS[id] as WeaponDefinition).team !== undefined);
    expect(teamOnly.sort()).toEqual(['lochin_ar7', 'sunqor_m4']);
    // The defenders' rifle is a little more accurate and does not take a helmeted head in one bullet.
    const helmetHead = (id: 'lochin_ar7' | 'sunqor_m4') => WEAPONS[id].damage * 4 * WEAPONS[id].armorPenetration;
    expect(helmetHead('sunqor_m4')).toBeLessThan(100);
    expect(WEAPONS.sunqor_m4.spread.baseDeg).toBeLessThan(WEAPONS.lochin_ar7.spread.baseDeg);
  });

  it('the shotgun fires pellets (D-042): strong up close, weak across a street', () => {
    const shotgun = WEAPONS.tofon_d12;
    expect(shotgun.pellets).toBe(9);
    const atMeters = (m: number) => shotgun.pellets * shotgun.damage * shotgun.falloffPer10m ** (m / 10);
    expect(atMeters(2)).toBeGreaterThan(150); // a body shot at a door kills
    expect(atMeters(20)).toBeLessThan(60); // across a street it does not
    expect(shotgun.rangeMeters).toBeLessThan(50);
  });

  it('the burst pistol (D-042): three rounds per press, faster than its pause between bursts', () => {
    const p3 = WEAPONS.uchqun_p3;
    expect(p3.fireMode).toBe('burst');
    expect(p3.burst.shots).toBe(3);
    expect(p3.burst.intervalSeconds).toBeLessThan(p3.fireIntervalSeconds);
    expect(p3.magazineSize % p3.burst.shots).toBe(0);
  });

  it('the validator checks pellets and burst fire', () => {
    const shotgun = WEAPONS.tofon_d12;
    expect(validateWeaponDefinition({ ...shotgun, pellets: 0 })).toEqual(['tofon_d12: pellets must be a whole number >= 1']);
    expect(validateWeaponDefinition({ ...shotgun, pellets: 2.5 })).toEqual(['tofon_d12: pellets must be a whole number >= 1']);
    expect(validateWeaponDefinition({ ...shotgun, pelletSpreadDeg: undefined })).toEqual(['tofon_d12: pellets need pelletSpreadDeg > 0']);
    expect(validateWeaponDefinition({ ...WEAPONS.lochin_ar7, pelletSpreadDeg: 2 })).toEqual(['lochin_ar7: pelletSpreadDeg without pellets']);
    const p3 = WEAPONS.uchqun_p3;
    expect(validateWeaponDefinition({ ...p3, burst: undefined })).toEqual(['uchqun_p3: burst fire needs its burst config']);
    expect(validateWeaponDefinition({ ...p3, burst: { shots: 1, intervalSeconds: 0 } })).toEqual([
      'uchqun_p3: burst.shots must be a whole number >= 2',
      'uchqun_p3: burst.intervalSeconds must be > 0',
    ]);
    expect(validateWeaponDefinition({ ...p3, magazineSize: 2 })).toEqual(['uchqun_p3: burst.shots must fit the magazine']);
    expect(validateWeaponDefinition({ ...WEAPONS.qalqon_p9, burst: p3.burst })).toEqual(['qalqon_p9: burst config without burst fire']);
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

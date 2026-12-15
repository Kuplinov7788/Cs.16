import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEY_BINDINGS,
  EMPTY_WEAPON_INPUT,
  TRAINING_LOADOUT,
  WEAPON_IDS,
  WEAPONS,
  isWeaponId,
  isWeaponSlot,
  mouseButtonCode,
  validateWeaponDefinition,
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

  it('the training loadout has at most one weapon per slot', () => {
    const slots = TRAINING_LOADOUT.map((id) => WEAPONS[id].slot);
    expect(new Set(slots).size).toBe(slots.length);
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

  it('fire is bound to the left mouse button, slots to the digit row', () => {
    expect(DEFAULT_KEY_BINDINGS.attack).toContain(mouseButtonCode(0));
    expect(DEFAULT_KEY_BINDINGS.slot1).toEqual(['Digit1']);
    expect(DEFAULT_KEY_BINDINGS.reload).toEqual(['KeyR']);
  });
});

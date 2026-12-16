import type { FireMode, WeaponSlot } from '../types/weapon.ts';

/** Inaccuracy cone (degrees, radius of the cone at the muzzle). */
export interface WeaponSpreadConfig {
  /** Standing still on the ground. */
  readonly baseDeg: number;
  /** Added at full running speed (scales linearly with horizontal speed / run speed). */
  readonly movingDeg: number;
  /** Added while airborne. */
  readonly airDeg: number;
  /** Multiplier while crouched (< 1 = more accurate). */
  readonly crouchMultiplier: number;
}

/**
 * Deterministic recoil: shot N of a burst adds `pattern[N]` = [pitch up, yaw right] degrees to the aim.
 * After the end of the pattern the entries from `loopFrom` repeat. The aim returns to the crosshair at
 * `recoveryDegPerSecond` when not firing.
 */
export interface WeaponRecoilConfig {
  readonly pattern: readonly (readonly [number, number])[];
  readonly loopFrom: number;
  readonly recoveryDegPerSecond: number;
  readonly maxPitchDeg: number;
  readonly maxYawDeg: number;
}

export interface WeaponDefinition {
  readonly id: string;
  /** Display name (original, D-009). */
  readonly name: string;
  readonly slot: WeaponSlot;
  readonly category: 'rifle' | 'pistol';
  readonly fireMode: FireMode;
  /** Damage of one bullet at point-blank range, before the hit-zone multiplier and armor (D-029). */
  readonly damage: number;
  /** Share of the damage that reaches health through armor or a helmet, (0, 1] (D-029). */
  readonly armorPenetration: number;
  /** Damage multiplier per 10 m of distance (1 = no falloff). */
  readonly falloffPer10m: number;
  /** Maximum bullet distance, m. */
  readonly rangeMeters: number;
  /** Time between shots, s (60 / rounds per minute). */
  readonly fireIntervalSeconds: number;
  readonly magazineSize: number;
  /** Spare rounds carried at spawn / purchase. */
  readonly reserveAmmo: number;
  readonly reloadSeconds: number;
  /** Time to draw the weapon after switching before it can fire, s. */
  readonly deploySeconds: number;
  /** Movement speed multiplier while this weapon is active (1 = unarmed speed). */
  readonly moveSpeedMultiplier: number;
  /** Price in the buy menu (Phase 3). */
  readonly price: number;
  readonly spread: WeaponSpreadConfig;
  readonly recoil: WeaponRecoilConfig;
}

export const WEAPON_IDS = ['lochin_ar7', 'qalqon_p9'] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

export const isWeaponId = (value: unknown): value is WeaponId =>
  typeof value === 'string' && (WEAPON_IDS as readonly string[]).includes(value);

/** Weapon catalogue. Values are original tuning for this game (D-009, D-028). */
export const WEAPONS: Readonly<Record<WeaponId, WeaponDefinition>> = Object.freeze({
  lochin_ar7: {
    id: 'lochin_ar7',
    name: 'Lochin AR-7',
    slot: 1,
    category: 'rifle',
    fireMode: 'automatic',
    damage: 32,
    armorPenetration: 0.77,
    falloffPer10m: 0.97,
    rangeMeters: 150,
    fireIntervalSeconds: 0.1, // 600 rounds per minute
    magazineSize: 30,
    reserveAmmo: 90,
    reloadSeconds: 2.4,
    deploySeconds: 0.8,
    moveSpeedMultiplier: 0.88,
    price: 2700,
    spread: { baseDeg: 0.12, movingDeg: 3.5, airDeg: 6, crouchMultiplier: 0.7 },
    recoil: {
      pattern: [
        [0.35, 0],
        [0.45, 0.05],
        [0.55, -0.05],
        [0.6, 0.1],
        [0.6, 0.15],
        [0.5, -0.2],
        [0.4, -0.3],
        [0.3, -0.3],
        [0.2, 0.35],
        [0.2, 0.4],
        [0.1, 0.3],
        [0.1, -0.4],
      ],
      loopFrom: 8,
      recoveryDegPerSecond: 9,
      maxPitchDeg: 5,
      maxYawDeg: 2,
    },
  },
  qalqon_p9: {
    id: 'qalqon_p9',
    name: 'Qalqon P-9',
    slot: 2,
    category: 'pistol',
    fireMode: 'semi',
    damage: 26,
    armorPenetration: 0.52,
    falloffPer10m: 0.92,
    rangeMeters: 80,
    fireIntervalSeconds: 0.16,
    magazineSize: 13,
    reserveAmmo: 52,
    reloadSeconds: 2.1,
    deploySeconds: 0.5,
    moveSpeedMultiplier: 0.96,
    price: 200,
    spread: { baseDeg: 0.2, movingDeg: 2, airDeg: 4.5, crouchMultiplier: 0.8 },
    recoil: {
      pattern: [[1.1, 0]],
      loopFrom: 0,
      recoveryDegPerSecond: 10,
      maxPitchDeg: 4,
      maxYawDeg: 1,
    },
  },
});

/** Weapons every player has in the training mode (no buy menu yet). */
export const TRAINING_LOADOUT: readonly WeaponId[] = Object.freeze(['lochin_ar7', 'qalqon_p9']);

/** Returns a list of problems (empty = valid). Run in tests for the whole catalogue. */
export const validateWeaponDefinition = (w: WeaponDefinition): string[] => {
  const problems: string[] = [];
  const positive: [string, number][] = [
    ['damage', w.damage],
    ['rangeMeters', w.rangeMeters],
    ['fireIntervalSeconds', w.fireIntervalSeconds],
    ['magazineSize', w.magazineSize],
    ['reloadSeconds', w.reloadSeconds],
    ['moveSpeedMultiplier', w.moveSpeedMultiplier],
    ['recoil.recoveryDegPerSecond', w.recoil.recoveryDegPerSecond],
  ];
  for (const [name, value] of positive) if (!(value > 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name} must be > 0`);
  const nonNegative: [string, number][] = [
    ['reserveAmmo', w.reserveAmmo],
    ['deploySeconds', w.deploySeconds],
    ['price', w.price],
    ['spread.baseDeg', w.spread.baseDeg],
    ['spread.movingDeg', w.spread.movingDeg],
    ['spread.airDeg', w.spread.airDeg],
    ['recoil.maxPitchDeg', w.recoil.maxPitchDeg],
    ['recoil.maxYawDeg', w.recoil.maxYawDeg],
  ];
  for (const [name, value] of nonNegative) if (!(value >= 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name} must be >= 0`);
  if (!Number.isInteger(w.magazineSize) || !Number.isInteger(w.reserveAmmo)) problems.push(`${w.id}: ammo must be integer`);
  if (!(w.falloffPer10m > 0 && w.falloffPer10m <= 1)) problems.push(`${w.id}: falloffPer10m must be in (0, 1]`);
  if (!(w.armorPenetration > 0 && w.armorPenetration <= 1)) problems.push(`${w.id}: armorPenetration must be in (0, 1]`);
  if (!(w.spread.crouchMultiplier > 0 && w.spread.crouchMultiplier <= 1)) problems.push(`${w.id}: crouchMultiplier must be in (0, 1]`);
  if (w.recoil.pattern.length === 0) problems.push(`${w.id}: recoil pattern is empty`);
  if (!(w.recoil.loopFrom >= 0 && w.recoil.loopFrom < w.recoil.pattern.length)) problems.push(`${w.id}: recoil.loopFrom out of range`);
  return problems;
};

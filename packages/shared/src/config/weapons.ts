import type { Team } from '../types/match.ts';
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

/**
 * Zoom scope (D-030). The secondary button cycles unscoped → each level → unscoped. Scoping is blocked while
 * reloading or drawing; switching weapons or reloading drops it.
 */
export interface WeaponScopeConfig {
  /** Field of view per zoom level, degrees (mouse sensitivity scales with the zoom). */
  readonly fovLevels: readonly number[];
  /** Inaccuracy added when firing without the scope, degrees (a sniper rifle is wild unscoped). */
  readonly unscopedSpreadDeg: number;
  /** Movement speed multiplier while scoped, on top of `moveSpeedMultiplier`. */
  readonly scopedSpeedMultiplier: number;
  /** Bolt action: the scope drops after a shot and comes back when the next round is chambered. */
  readonly rezoomAfterShot: boolean;
}

/**
 * Burst fire (D-042): one press fires `shots` rounds `intervalSeconds` apart, even if the trigger is let go; the
 * next burst can start `fireIntervalSeconds` after the last round of this one.
 */
export interface WeaponBurstConfig {
  readonly shots: number;
  readonly intervalSeconds: number;
}

/** Properties every weapon has. */
interface WeaponBase {
  readonly id: string;
  /** Display name (original, D-009). */
  readonly name: string;
  readonly slot: WeaponSlot;
  /** Only this side can buy it (D-042); omitted = both sides. */
  readonly team?: Team;
  /** Time to draw the weapon after switching before it can be used, s. */
  readonly deploySeconds: number;
  /** Movement speed multiplier while this weapon is active (1 = unarmed speed). */
  readonly moveSpeedMultiplier: number;
  /** Share of the damage that reaches health through armor or a helmet, (0, 1] (D-029). */
  readonly armorPenetration: number;
  /** Price in the buy menu (Phase 3). */
  readonly price: number;
}

export const FIREARM_CATEGORIES = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'machinegun'] as const;
export type FirearmCategory = (typeof FIREARM_CATEGORIES)[number];

export interface FirearmDefinition extends WeaponBase {
  readonly kind: 'firearm';
  readonly category: FirearmCategory;
  readonly fireMode: FireMode;
  /** With `fireMode: 'burst'`: rounds per press and their interval (`fireIntervalSeconds` is then the pause between bursts). */
  readonly burst?: WeaponBurstConfig;
  /**
   * Damage of one bullet (one pellet of a shotgun shell) at point-blank range, before the hit-zone multiplier and
   * armor (D-029).
   */
  readonly damage: number;
  /** Pellets per shot (shotgun, D-042): each is a bullet of its own; omitted = 1. */
  readonly pellets?: number;
  /** The pellets scatter around the shot's direction within this cone (radius, degrees); needed with pellets > 1. */
  readonly pelletSpreadDeg?: number;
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
  readonly spread: WeaponSpreadConfig;
  readonly recoil: WeaponRecoilConfig;
  readonly scope?: WeaponScopeConfig;
}

/** One melee strike: a short ray from the eye; no falloff and no hit-zone multiplier (D-030). */
export interface MeleeAttackConfig {
  readonly damage: number;
  /** Reach from the eye, m. */
  readonly rangeMeters: number;
  /** Time until the next strike, s. */
  readonly intervalSeconds: number;
}

export interface MeleeDefinition extends WeaponBase {
  readonly kind: 'melee';
  readonly category: 'knife';
  /** Primary button: quick slash (repeats while held). */
  readonly light: MeleeAttackConfig;
  /** Secondary button: slow, strong stab. */
  readonly heavy: MeleeAttackConfig;
}

export type GrenadeEffect = 'explosive' | 'flash' | 'smoke';

/** When a thrown grenade goes off: after a fixed fuse, or once it has (almost) stopped rolling (smoke). */
export type GrenadeDetonation =
  | { readonly kind: 'timer'; readonly seconds: number }
  | { readonly kind: 'rest'; readonly minSeconds: number; readonly maxSeconds: number; readonly restSpeed: number };

/** Explosive: damage at the centre, falling linearly to 0 at `radius`; walls block it (D-033). */
export interface GrenadeExplosionConfig {
  readonly damage: number;
  readonly radius: number;
}

/** Flash: blinds whoever sees it, by distance and by how directly they look at it (D-033). */
export interface GrenadeFlashConfig {
  /** No effect from this distance on, m. */
  readonly radius: number;
  /** Blind time at point-blank range, looking straight at it, s. */
  readonly maxBlindSeconds: number;
  /** Full effect within this angle from the view direction, degrees; it fades to `behindFactor` at 180°. */
  readonly fullAngleDeg: number;
  readonly behindFactor: number;
}

/** Smoke: a sphere that hides everything behind it for a while. */
export interface GrenadeSmokeConfig {
  readonly radius: number;
  readonly durationSeconds: number;
  /** The cloud grows to full size over this time, s (and thins out over the same time at the end). */
  readonly growSeconds: number;
}

export interface GrenadeDefinition extends WeaponBase {
  readonly kind: 'grenade';
  readonly category: 'grenade';
  readonly effect: GrenadeEffect;
  /** How many of this grenade a player can carry. */
  readonly maxCarry: number;
  /** Throw speed, m/s: primary button (overhand), secondary (underhand lob); both buttons = the average. */
  readonly throwSpeed: number;
  readonly lobSpeed: number;
  /** The throw leaves this much above the view direction, degrees. */
  readonly throwPitchUpDeg: number;
  /** Share of the player's velocity added to the throw, [0, 1]. */
  readonly inheritVelocity: number;
  /** Time after a throw before the next grenade is ready, s. */
  readonly throwRecoverySeconds: number;
  readonly projectileRadius: number;
  readonly detonation: GrenadeDetonation;
  readonly explosion?: GrenadeExplosionConfig;
  readonly flash?: GrenadeFlashConfig;
  readonly smoke?: GrenadeSmokeConfig;
}

/**
 * The attackers' bomb (slot 5, D-035): held with the primary button inside a bombsite it is planted; then the
 * round timer becomes its fuse (`MatchRulesConfig.bombSeconds`). Defenders defuse it by holding "use" next to it.
 */
export interface BombDefinition extends WeaponBase {
  readonly kind: 'bomb';
  readonly category: 'bomb';
  /** Holding the primary button this long (on the ground, inside a site) plants it; letting go starts over. */
  readonly plantSeconds: number;
  /** Defuse time without / with a defuse kit (the kit comes with the buy menu, TASK 012). */
  readonly defuseSeconds: number;
  readonly kitDefuseSeconds: number;
  /** A defender's feet must be this close to the bomb to defuse it, m. */
  readonly defuseRangeMeters: number;
  /** Damage by distance from the bomb, linear to 0 at the radius; walls do not stop it (D-035). */
  readonly explosion: GrenadeExplosionConfig;
  /** A dropped bomb is picked up by an attacker whose feet come this close, m. */
  readonly pickupRadius: number;
  /** The one who dropped it cannot pick it up again for this long, s (it would stick to their feet). */
  readonly pickupDelaySeconds: number;
  /** Dropping tosses it forward at this speed (plus the player's velocity), m/s. */
  readonly dropSpeed: number;
  /** Physics radius of the dropped bomb, m. */
  readonly projectileRadius: number;
}

export type WeaponDefinition = FirearmDefinition | MeleeDefinition | GrenadeDefinition | BombDefinition;

export const isFirearm = (w: WeaponDefinition): w is FirearmDefinition => w.kind === 'firearm';
export const isGrenade = (w: WeaponDefinition): w is GrenadeDefinition => w.kind === 'grenade';
export const isBomb = (w: WeaponDefinition): w is BombDefinition => w.kind === 'bomb';

export const WEAPON_IDS = [
  'lochin_ar7',
  'burgut_sr1',
  'qalqon_p9',
  'tig_knife',
  'guldurak_he',
  'chaqin_fb',
  'tuman_sg',
  'zilzila_z1',
  // TASK 017 (D-042)
  'uchqun_p3',
  'bars_d50',
  'shamol_s5',
  'boron_s9',
  'tofon_d12',
  'sunqor_m4',
  'kalxat_sr2',
  'ajdar_mg1',
] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

export const isWeaponId = (value: unknown): value is WeaponId =>
  typeof value === 'string' && (WEAPON_IDS as readonly string[]).includes(value);

/** Weapon catalogue. Values are original tuning for this game (D-009, D-028, D-030, D-042). */
export const WEAPONS = Object.freeze({
  lochin_ar7: {
    kind: 'firearm',
    id: 'lochin_ar7',
    name: 'Lochin AR-7',
    slot: 1,
    team: 'attack', // the defenders' rifle is Sunqor M-4 (D-042)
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
  burgut_sr1: {
    kind: 'firearm',
    id: 'burgut_sr1',
    name: 'Burgut SR-1',
    slot: 1,
    category: 'sniper',
    fireMode: 'semi',
    damage: 115,
    armorPenetration: 0.97,
    falloffPer10m: 0.99,
    rangeMeters: 250,
    fireIntervalSeconds: 1.45, // bolt action
    magazineSize: 5,
    reserveAmmo: 20,
    reloadSeconds: 3.6,
    deploySeconds: 1.1,
    moveSpeedMultiplier: 0.8,
    price: 4600,
    spread: { baseDeg: 0.02, movingDeg: 6, airDeg: 12, crouchMultiplier: 0.8 },
    recoil: {
      pattern: [[2.2, 0]],
      loopFrom: 0,
      recoveryDegPerSecond: 6,
      maxPitchDeg: 4,
      maxYawDeg: 0.5,
    },
    scope: { fovLevels: [40, 15], unscopedSpreadDeg: 4, scopedSpeedMultiplier: 0.6, rezoomAfterShot: true },
  },
  qalqon_p9: {
    kind: 'firearm',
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
  tig_knife: {
    kind: 'melee',
    id: 'tig_knife',
    name: "Tig'",
    slot: 3,
    category: 'knife',
    deploySeconds: 0.4,
    moveSpeedMultiplier: 1,
    armorPenetration: 0.85,
    price: 0,
    light: { damage: 40, rangeMeters: 1.6, intervalSeconds: 0.45 },
    heavy: { damage: 70, rangeMeters: 1.3, intervalSeconds: 1.1 },
  },
  guldurak_he: {
    kind: 'grenade',
    id: 'guldurak_he',
    name: 'Guldurak HE',
    slot: 4,
    category: 'grenade',
    effect: 'explosive',
    deploySeconds: 0.6,
    moveSpeedMultiplier: 0.98,
    armorPenetration: 0.5,
    price: 300,
    maxCarry: 1,
    throwSpeed: 15,
    lobSpeed: 7,
    throwPitchUpDeg: 6,
    inheritVelocity: 1,
    throwRecoverySeconds: 0.6,
    projectileRadius: 0.05,
    detonation: { kind: 'timer', seconds: 1.6 },
    explosion: { damage: 98, radius: 7 },
  },
  chaqin_fb: {
    kind: 'grenade',
    id: 'chaqin_fb',
    name: 'Chaqin FB',
    slot: 4,
    category: 'grenade',
    effect: 'flash',
    deploySeconds: 0.6,
    moveSpeedMultiplier: 0.98,
    armorPenetration: 1,
    price: 200,
    maxCarry: 2,
    throwSpeed: 15,
    lobSpeed: 7,
    throwPitchUpDeg: 6,
    inheritVelocity: 1,
    throwRecoverySeconds: 0.6,
    projectileRadius: 0.05,
    detonation: { kind: 'timer', seconds: 1.6 },
    flash: { radius: 22, maxBlindSeconds: 4, fullAngleDeg: 55, behindFactor: 0.15 },
  },
  tuman_sg: {
    kind: 'grenade',
    id: 'tuman_sg',
    name: 'Tuman SG',
    slot: 4,
    category: 'grenade',
    effect: 'smoke',
    deploySeconds: 0.6,
    moveSpeedMultiplier: 0.98,
    armorPenetration: 1,
    price: 300,
    maxCarry: 1,
    throwSpeed: 15,
    lobSpeed: 7,
    throwPitchUpDeg: 6,
    inheritVelocity: 1,
    throwRecoverySeconds: 0.6,
    projectileRadius: 0.05,
    detonation: { kind: 'rest', minSeconds: 1, maxSeconds: 6, restSpeed: 0.4 },
    smoke: { radius: 3.6, durationSeconds: 15, growSeconds: 1.2 },
  },
  zilzila_z1: {
    kind: 'bomb',
    id: 'zilzila_z1',
    name: 'Zilzila Z-1',
    slot: 5,
    category: 'bomb',
    deploySeconds: 0.75,
    moveSpeedMultiplier: 1,
    armorPenetration: 0.5, // armor softens the blast like an HE grenade's (D-029); near the bomb it kills anyway
    price: 0,
    plantSeconds: 3,
    defuseSeconds: 10,
    kitDefuseSeconds: 5,
    defuseRangeMeters: 1.5,
    explosion: { damage: 500, radius: 18 },
    pickupRadius: 1,
    pickupDelaySeconds: 1,
    dropSpeed: 4,
    projectileRadius: 0.1,
  },
  // ---- TASK 017 (D-042): the rest of the arsenal ----
  uchqun_p3: {
    kind: 'firearm',
    id: 'uchqun_p3',
    name: 'Uchqun P-3',
    slot: 2,
    category: 'pistol',
    fireMode: 'burst',
    burst: { shots: 3, intervalSeconds: 0.055 },
    damage: 24,
    armorPenetration: 0.5,
    falloffPer10m: 0.9,
    rangeMeters: 70,
    fireIntervalSeconds: 0.45, // pause after a burst
    magazineSize: 18,
    reserveAmmo: 72,
    reloadSeconds: 2.3,
    deploySeconds: 0.5,
    moveSpeedMultiplier: 0.96,
    price: 400,
    spread: { baseDeg: 0.25, movingDeg: 2.2, airDeg: 4.5, crouchMultiplier: 0.8 },
    recoil: {
      pattern: [
        [0.6, 0],
        [0.7, 0.1],
        [0.8, -0.1],
      ],
      loopFrom: 1,
      recoveryDegPerSecond: 9,
      maxPitchDeg: 4,
      maxYawDeg: 1,
    },
  },
  bars_d50: {
    kind: 'firearm',
    id: 'bars_d50',
    name: 'Bars D-50',
    slot: 2,
    category: 'pistol',
    fireMode: 'semi',
    damage: 55,
    armorPenetration: 0.9,
    falloffPer10m: 0.93,
    rangeMeters: 100,
    fireIntervalSeconds: 0.27,
    magazineSize: 7,
    reserveAmmo: 35,
    reloadSeconds: 2.3,
    deploySeconds: 0.6,
    moveSpeedMultiplier: 0.94,
    price: 700,
    spread: { baseDeg: 0.3, movingDeg: 3, airDeg: 6, crouchMultiplier: 0.75 },
    recoil: {
      pattern: [[2.6, 0.2]],
      loopFrom: 0,
      recoveryDegPerSecond: 7,
      maxPitchDeg: 6,
      maxYawDeg: 1.5,
    },
  },
  shamol_s5: {
    kind: 'firearm',
    id: 'shamol_s5',
    name: 'Shamol S-5',
    slot: 1,
    category: 'smg',
    fireMode: 'automatic',
    damage: 25,
    armorPenetration: 0.6,
    falloffPer10m: 0.86,
    rangeMeters: 60,
    fireIntervalSeconds: 0.075, // 800 rounds per minute
    magazineSize: 30,
    reserveAmmo: 120,
    reloadSeconds: 2.3,
    deploySeconds: 0.6,
    moveSpeedMultiplier: 0.97,
    price: 1200,
    spread: { baseDeg: 0.35, movingDeg: 1.6, airDeg: 5, crouchMultiplier: 0.8 },
    recoil: {
      pattern: [
        [0.25, 0],
        [0.3, 0.05],
        [0.35, -0.05],
        [0.35, 0.1],
        [0.3, 0.15],
        [0.25, -0.15],
        [0.2, -0.2],
        [0.15, 0.2],
        [0.1, 0.25],
        [0.1, -0.25],
      ],
      loopFrom: 6,
      recoveryDegPerSecond: 11,
      maxPitchDeg: 3.5,
      maxYawDeg: 1.5,
    },
  },
  boron_s9: {
    kind: 'firearm',
    id: 'boron_s9',
    name: "Bo'ron S-9",
    slot: 1,
    category: 'smg',
    fireMode: 'automatic',
    damage: 29,
    armorPenetration: 0.65,
    falloffPer10m: 0.88,
    rangeMeters: 70,
    fireIntervalSeconds: 0.085, // ~700 rounds per minute
    magazineSize: 25,
    reserveAmmo: 100,
    reloadSeconds: 2.5,
    deploySeconds: 0.6,
    moveSpeedMultiplier: 0.95,
    price: 1500,
    spread: { baseDeg: 0.3, movingDeg: 2, airDeg: 5.5, crouchMultiplier: 0.8 },
    recoil: {
      pattern: [
        [0.3, 0],
        [0.4, 0.05],
        [0.45, -0.05],
        [0.45, 0.1],
        [0.4, 0.15],
        [0.3, -0.2],
        [0.25, -0.25],
        [0.2, 0.25],
        [0.15, 0.3],
        [0.1, -0.3],
      ],
      loopFrom: 6,
      recoveryDegPerSecond: 10,
      maxPitchDeg: 4,
      maxYawDeg: 1.8,
    },
  },
  tofon_d12: {
    kind: 'firearm',
    id: 'tofon_d12',
    name: "To'fon D-12",
    slot: 1,
    category: 'shotgun',
    fireMode: 'semi',
    damage: 24, // per pellet
    pellets: 9,
    pelletSpreadDeg: 3.2,
    armorPenetration: 0.5,
    falloffPer10m: 0.45, // strong at the door, weak across a street
    rangeMeters: 35,
    fireIntervalSeconds: 0.85, // pump action
    magazineSize: 7,
    reserveAmmo: 32,
    reloadSeconds: 3,
    deploySeconds: 0.7,
    moveSpeedMultiplier: 0.9,
    price: 1100,
    spread: { baseDeg: 0.5, movingDeg: 1.5, airDeg: 4, crouchMultiplier: 0.9 },
    recoil: {
      pattern: [[3, 0]],
      loopFrom: 0,
      recoveryDegPerSecond: 8,
      maxPitchDeg: 6,
      maxYawDeg: 1,
    },
  },
  sunqor_m4: {
    kind: 'firearm',
    id: 'sunqor_m4',
    name: 'Sunqor M-4',
    slot: 1,
    team: 'defense', // the attackers' rifle is Lochin AR-7 (D-042)
    category: 'rifle',
    fireMode: 'automatic',
    damage: 30,
    armorPenetration: 0.7,
    falloffPer10m: 0.97,
    rangeMeters: 150,
    fireIntervalSeconds: 0.09, // ~670 rounds per minute
    magazineSize: 30,
    reserveAmmo: 90,
    reloadSeconds: 3,
    deploySeconds: 0.8,
    moveSpeedMultiplier: 0.9,
    price: 3000,
    spread: { baseDeg: 0.1, movingDeg: 3.2, airDeg: 6, crouchMultiplier: 0.7 },
    recoil: {
      pattern: [
        [0.3, 0],
        [0.4, 0.05],
        [0.45, -0.05],
        [0.5, 0.1],
        [0.5, 0.12],
        [0.4, -0.15],
        [0.35, -0.25],
        [0.25, -0.25],
        [0.2, 0.3],
        [0.15, 0.3],
        [0.1, 0.25],
        [0.1, -0.3],
      ],
      loopFrom: 8,
      recoveryDegPerSecond: 9.5,
      maxPitchDeg: 4.5,
      maxYawDeg: 1.8,
    },
  },
  kalxat_sr2: {
    kind: 'firearm',
    id: 'kalxat_sr2',
    name: 'Kalxat SR-2',
    slot: 1,
    category: 'sniper',
    fireMode: 'semi',
    damage: 78,
    armorPenetration: 0.85,
    falloffPer10m: 0.98,
    rangeMeters: 220,
    fireIntervalSeconds: 1.2, // bolt action
    magazineSize: 10,
    reserveAmmo: 30,
    reloadSeconds: 3,
    deploySeconds: 1,
    moveSpeedMultiplier: 0.94,
    price: 1800,
    spread: { baseDeg: 0.03, movingDeg: 4.5, airDeg: 9, crouchMultiplier: 0.8 },
    recoil: {
      pattern: [[1.6, 0]],
      loopFrom: 0,
      recoveryDegPerSecond: 6,
      maxPitchDeg: 3,
      maxYawDeg: 0.5,
    },
    scope: { fovLevels: [40, 18], unscopedSpreadDeg: 2.2, scopedSpeedMultiplier: 0.7, rezoomAfterShot: true },
  },
  ajdar_mg1: {
    kind: 'firearm',
    id: 'ajdar_mg1',
    name: 'Ajdar MG-1',
    slot: 1,
    category: 'machinegun',
    fireMode: 'automatic',
    damage: 31,
    armorPenetration: 0.75,
    falloffPer10m: 0.96,
    rangeMeters: 140,
    fireIntervalSeconds: 0.08, // 750 rounds per minute
    magazineSize: 100,
    reserveAmmo: 200,
    reloadSeconds: 5.5,
    deploySeconds: 1.3,
    moveSpeedMultiplier: 0.8,
    price: 5000,
    spread: { baseDeg: 0.45, movingDeg: 4.5, airDeg: 8, crouchMultiplier: 0.65 },
    recoil: {
      pattern: [
        [0.4, 0],
        [0.5, 0.1],
        [0.55, -0.1],
        [0.55, 0.15],
        [0.5, 0.2],
        [0.4, -0.25],
        [0.35, -0.3],
        [0.3, 0.35],
        [0.25, 0.4],
        [0.2, -0.4],
        [0.2, 0.4],
        [0.15, -0.35],
      ],
      loopFrom: 6,
      recoveryDegPerSecond: 7,
      maxPitchDeg: 6,
      maxYawDeg: 3,
    },
  },
} as const satisfies Record<WeaponId, WeaponDefinition>);

/** The bomb the attackers get in rounds on a map with bombsites (D-035). */
export const ROUNDS_BOMB = 'zilzila_z1' satisfies WeaponId;

/** A thrown grenade leaves the hand this far in front of the eye (less if a wall is closer), m. */
export const GRENADE_RELEASE_AHEAD_METERS = 0.3;
/** Explosions and flashes are traced from this far above the grenade, so the floor it lies on does not block them, m. */
export const GRENADE_OCCLUSION_LIFT_METERS = 0.1;

/** Grenades in the training loadout (slot 4; pressing 4 again picks the next type). */
export const TRAINING_GRENADES = Object.freeze(['guldurak_he', 'chaqin_fb', 'tuman_sg'] as const);

/** Primary weapons offered in the training mode: every slot-1 firearm, to try them without money (D-042). */
export const TRAINING_PRIMARIES = Object.freeze([
  'lochin_ar7',
  'sunqor_m4',
  'shamol_s5',
  'boron_s9',
  'tofon_d12',
  'ajdar_mg1',
  'kalxat_sr2',
  'burgut_sr1',
] as const satisfies readonly WeaponId[]);
export type TrainingPrimary = (typeof TRAINING_PRIMARIES)[number];

export const isTrainingPrimary = (value: unknown): value is TrainingPrimary =>
  typeof value === 'string' && (TRAINING_PRIMARIES as readonly string[]).includes(value);

/** Training loadout (no buy menu yet): the chosen primary, the pistol, the knife and one of each grenade type. */
export const trainingLoadout = (primary: TrainingPrimary = 'lochin_ar7'): readonly WeaponId[] =>
  Object.freeze([primary, 'qalqon_p9', 'tig_knife', ...TRAINING_GRENADES]);

/** Default training loadout. */
export const TRAINING_LOADOUT: readonly WeaponId[] = trainingLoadout();

/** Rounds start with the pistol and the knife; everything else is bought (D-037). */
export const ROUNDS_START_LOADOUT: readonly WeaponId[] = Object.freeze(['qalqon_p9', 'tig_knife'] as const);

const validateMelee = (w: MeleeDefinition): string[] => {
  const problems: string[] = [];
  for (const [name, attack] of [['light', w.light], ['heavy', w.heavy]] as const) {
    for (const [field, value] of Object.entries(attack)) {
      if (!(value > 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name}.${field} must be > 0`);
    }
  }
  return problems;
};

const validateBase = (w: WeaponDefinition): string[] => {
  const problems: string[] = [];
  if (!(w.moveSpeedMultiplier > 0) || !Number.isFinite(w.moveSpeedMultiplier)) problems.push(`${w.id}: moveSpeedMultiplier must be > 0`);
  if (!(w.deploySeconds >= 0) || !(w.price >= 0)) problems.push(`${w.id}: deploySeconds and price must be >= 0`);
  if (!(w.armorPenetration > 0 && w.armorPenetration <= 1)) problems.push(`${w.id}: armorPenetration must be in (0, 1]`);
  return problems;
};

const validateGrenade = (w: GrenadeDefinition): string[] => {
  const problems: string[] = [];
  const positive: [string, number][] = [
    ['maxCarry', w.maxCarry],
    ['throwSpeed', w.throwSpeed],
    ['lobSpeed', w.lobSpeed],
    ['projectileRadius', w.projectileRadius],
  ];
  for (const [name, value] of positive) if (!(value > 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name} must be > 0`);
  if (!Number.isInteger(w.maxCarry)) problems.push(`${w.id}: maxCarry must be integer`);
  if (!(w.lobSpeed < w.throwSpeed)) problems.push(`${w.id}: lobSpeed must be below throwSpeed`);
  if (!(w.inheritVelocity >= 0 && w.inheritVelocity <= 1)) problems.push(`${w.id}: inheritVelocity must be in [0, 1]`);
  if (!(w.throwRecoverySeconds >= 0)) problems.push(`${w.id}: throwRecoverySeconds must be >= 0`);
  const d = w.detonation;
  if (d.kind === 'timer' && !(d.seconds > 0)) problems.push(`${w.id}: detonation.seconds must be > 0`);
  if (d.kind === 'rest' && !(d.minSeconds >= 0 && d.maxSeconds > d.minSeconds && d.restSpeed > 0)) {
    problems.push(`${w.id}: detonation needs 0 <= minSeconds < maxSeconds and restSpeed > 0`);
  }
  const section = { explosive: w.explosion, flash: w.flash, smoke: w.smoke }[w.effect];
  if (!section) problems.push(`${w.id}: effect '${w.effect}' needs its config section`);
  if (w.explosion && !(w.explosion.damage > 0 && w.explosion.radius > 0)) problems.push(`${w.id}: explosion damage and radius must be > 0`);
  if (w.flash) {
    const f = w.flash;
    if (!(f.radius > 0 && f.maxBlindSeconds > 0)) problems.push(`${w.id}: flash radius and maxBlindSeconds must be > 0`);
    if (!(f.fullAngleDeg > 0 && f.fullAngleDeg < 180)) problems.push(`${w.id}: flash.fullAngleDeg must be in (0, 180)`);
    if (!(f.behindFactor >= 0 && f.behindFactor <= 1)) problems.push(`${w.id}: flash.behindFactor must be in [0, 1]`);
  }
  if (w.smoke && !(w.smoke.radius > 0 && w.smoke.durationSeconds > 2 * w.smoke.growSeconds && w.smoke.growSeconds > 0)) {
    problems.push(`${w.id}: smoke needs radius > 0 and durationSeconds > 2 × growSeconds > 0`);
  }
  return problems;
};

const validateBomb = (w: BombDefinition): string[] => {
  const problems: string[] = [];
  const positive: [string, number][] = [
    ['plantSeconds', w.plantSeconds],
    ['defuseSeconds', w.defuseSeconds],
    ['kitDefuseSeconds', w.kitDefuseSeconds],
    ['defuseRangeMeters', w.defuseRangeMeters],
    ['explosion.damage', w.explosion.damage],
    ['explosion.radius', w.explosion.radius],
    ['pickupRadius', w.pickupRadius],
    ['projectileRadius', w.projectileRadius],
  ];
  for (const [name, value] of positive) if (!(value > 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name} must be > 0`);
  if (!(w.kitDefuseSeconds < w.defuseSeconds)) problems.push(`${w.id}: kitDefuseSeconds must be below defuseSeconds`);
  if (!(w.pickupDelaySeconds >= 0) || !(w.dropSpeed >= 0)) problems.push(`${w.id}: pickupDelaySeconds and dropSpeed must be >= 0`);
  if (w.slot !== 5) problems.push(`${w.id}: the bomb belongs in slot 5`);
  return problems;
};

/** Returns a list of problems (empty = valid). Run in tests for the whole catalogue. */
export const validateWeaponDefinition = (w: WeaponDefinition): string[] => {
  if (w.kind === 'melee') return [...validateBase(w), ...validateMelee(w)];
  if (w.kind === 'grenade') return [...validateBase(w), ...validateGrenade(w)];
  if (w.kind === 'bomb') return [...validateBase(w), ...validateBomb(w)];
  const problems: string[] = validateBase(w);
  const positive: [string, number][] = [
    ['damage', w.damage],
    ['rangeMeters', w.rangeMeters],
    ['fireIntervalSeconds', w.fireIntervalSeconds],
    ['magazineSize', w.magazineSize],
    ['reloadSeconds', w.reloadSeconds],
    ['recoil.recoveryDegPerSecond', w.recoil.recoveryDegPerSecond],
  ];
  for (const [name, value] of positive) if (!(value > 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name} must be > 0`);
  const nonNegative: [string, number][] = [
    ['reserveAmmo', w.reserveAmmo],
    ['spread.baseDeg', w.spread.baseDeg],
    ['spread.movingDeg', w.spread.movingDeg],
    ['spread.airDeg', w.spread.airDeg],
    ['recoil.maxPitchDeg', w.recoil.maxPitchDeg],
    ['recoil.maxYawDeg', w.recoil.maxYawDeg],
  ];
  for (const [name, value] of nonNegative) if (!(value >= 0) || !Number.isFinite(value)) problems.push(`${w.id}: ${name} must be >= 0`);
  if (!Number.isInteger(w.magazineSize) || !Number.isInteger(w.reserveAmmo)) problems.push(`${w.id}: ammo must be integer`);
  if (!(w.falloffPer10m > 0 && w.falloffPer10m <= 1)) problems.push(`${w.id}: falloffPer10m must be in (0, 1]`);
  if (!(w.spread.crouchMultiplier > 0 && w.spread.crouchMultiplier <= 1)) problems.push(`${w.id}: crouchMultiplier must be in (0, 1]`);
  if (w.recoil.pattern.length === 0) problems.push(`${w.id}: recoil pattern is empty`);
  if (!(w.recoil.loopFrom >= 0 && w.recoil.loopFrom < w.recoil.pattern.length)) problems.push(`${w.id}: recoil.loopFrom out of range`);
  const pellets = w.pellets ?? 1;
  if (!(Number.isInteger(pellets) && pellets >= 1)) problems.push(`${w.id}: pellets must be a whole number >= 1`);
  if (pellets > 1 && !(w.pelletSpreadDeg !== undefined && w.pelletSpreadDeg > 0 && Number.isFinite(w.pelletSpreadDeg))) {
    problems.push(`${w.id}: pellets need pelletSpreadDeg > 0`);
  }
  if (pellets === 1 && w.pelletSpreadDeg !== undefined) problems.push(`${w.id}: pelletSpreadDeg without pellets`);
  if (w.fireMode === 'burst') {
    const b = w.burst;
    if (!b) problems.push(`${w.id}: burst fire needs its burst config`);
    else {
      if (!(Number.isInteger(b.shots) && b.shots >= 2)) problems.push(`${w.id}: burst.shots must be a whole number >= 2`);
      if (!(b.intervalSeconds > 0 && Number.isFinite(b.intervalSeconds))) problems.push(`${w.id}: burst.intervalSeconds must be > 0`);
      if (b.shots > w.magazineSize) problems.push(`${w.id}: burst.shots must fit the magazine`);
    }
  } else if (w.burst) problems.push(`${w.id}: burst config without burst fire`);
  if (w.scope) {
    const { fovLevels, unscopedSpreadDeg, scopedSpeedMultiplier } = w.scope;
    if (fovLevels.length === 0 || fovLevels.some((f) => !(f > 0 && f < 180))) problems.push(`${w.id}: scope.fovLevels must be in (0, 180)`);
    if (fovLevels.some((f, i) => i > 0 && !(f < fovLevels[i - 1]!))) problems.push(`${w.id}: scope.fovLevels must zoom in step by step`);
    if (!(unscopedSpreadDeg >= 0)) problems.push(`${w.id}: scope.unscopedSpreadDeg must be >= 0`);
    if (!(scopedSpeedMultiplier > 0 && scopedSpeedMultiplier <= 1)) problems.push(`${w.id}: scope.scopedSpeedMultiplier must be in (0, 1]`);
  }
  return problems;
};

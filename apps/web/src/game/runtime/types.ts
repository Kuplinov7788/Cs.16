import type {
  HitZone,
  MovementInput,
  Stance,
  SurfaceMaterial,
  Vec3,
  WeaponId,
  WeaponInput,
  WeaponSlot,
} from '@tactical/shared';

/** Anything that can feed player input into the runtime (keyboard/mouse, scripted tests, network replay). */
export interface InputSource {
  /** Mouse movement since the previous call, pixels. */
  consumeLookDelta(): { dx: number; dy: number };
  /** Movement input for one fixed tick. Consumes edge-triggered presses (jump). */
  sampleMovement(yaw: number): MovementInput;
  /** Weapon input for one fixed tick. Consumes edge-triggered presses (fire, reload, slots). */
  sampleWeapon(): WeaponInput;
}

/** A bullet impact, kept for rendering marks (ring buffer, see `GameRuntime.getImpacts`). */
export interface ImpactMark {
  readonly point: Vec3;
  readonly normal: Vec3;
  /** True if the bullet hit a target (no mark is drawn on targets). */
  readonly onTarget: boolean;
}

/** Id of the local player in kill events (the single-player runtime has exactly one shooter). */
export const LOCAL_PLAYER_ID = 'player';

/** Emitted synchronously when a bullet hits a target (hit marker, target flash). */
export interface TargetHitEvent {
  readonly targetId: string;
  readonly zone: HitZone;
  /** Health removed by this hit (after the zone multiplier and armor). */
  readonly damage: number;
  readonly armorDamage: number;
  readonly distance: number;
  /** This hit took the target's last health point. */
  readonly killed: boolean;
  /** Target's health and armor after the hit. */
  readonly health: number;
  readonly armor: number;
}

/** Emitted synchronously when a body is killed (kill feed). */
export interface KillEvent {
  /** Increments with every kill of the session (stable React key). */
  readonly seq: number;
  readonly killerId: string;
  readonly victimId: string;
  readonly weaponId: WeaponId;
  /** Display name from the runtime's own weapon set (not the global table: BR-024). */
  readonly weaponName: string;
  readonly headshot: boolean;
  readonly tick: number;
}

/** Camera transform for rendering (interpolated between fixed ticks). */
export interface CameraPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

/** Values shown in the HUD. Rounded so that unchanged values do not trigger React renders. */
export interface HudSnapshot {
  readonly speed: number;
  readonly stance: Stance;
  readonly grounded: boolean;
  readonly surface: SurfaceMaterial | null;
  readonly fps: number;
  /** Active weapon display name, or null without a weapon. */
  readonly weaponName: string | null;
  readonly weaponSlot: WeaponSlot | null;
  readonly magazine: number;
  readonly reserve: number;
  readonly reloading: boolean;
  /** Last target hit (rounded), or null before the first hit. */
  readonly lastHitDamage: number | null;
  readonly lastHitDistance: number | null;
  readonly lastHitZone: HitZone | null;
  /** Current state of the last target hit (it updates when the target respawns), or null. */
  readonly lastTargetId: string | null;
  readonly lastTargetHealth: number | null;
  readonly lastTargetArmor: number | null;
}

/** Weapon values the e2e test needs (read from the running game, never copied: BR-024). */
export interface DebugWeaponConfig {
  readonly id: string;
  readonly name: string;
  readonly magazineSize: number;
  readonly reserveAmmo: number;
  readonly reloadSeconds: number;
}

/** Configuration the runtime actually uses, exposed to the `?debug=1` hook so e2e tests do not copy it. */
export interface DebugConfig {
  readonly loadout: readonly DebugWeaponConfig[];
  readonly walkSpeed: number;
  readonly runSpeed: number;
  readonly capsuleRadius: number;
  readonly standingEyeHeight: number;
  readonly crouchingEyeHeight: number;
  readonly pitchLimitDeg: number;
  readonly targetRespawnSeconds: number;
}

/** Read-only state exposed to the `?debug=1` hook and e2e tests. */
export interface DebugSnapshot {
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly grounded: boolean;
  readonly stance: Stance;
  readonly crouchAmount: number;
  readonly eyeHeight: number;
  readonly surface: SurfaceMaterial | null;
  readonly yaw: number;
  readonly pitch: number;
  readonly tick: number;
  readonly respawns: number;
  /** Movement speed multiplier of the active weapon. */
  readonly speedScale: number;
  readonly weapon: {
    readonly slot: WeaponSlot;
    readonly id: WeaponId;
    readonly magazine: number;
    readonly reserve: number;
    readonly reloading: boolean;
    readonly deploying: boolean;
  } | null;
  readonly recoilPitch: number;
  readonly shotsFired: number;
  /** Hits per target id. */
  readonly targetHits: Readonly<Record<string, number>>;
  /** Health, armor and life of every training target. */
  readonly targets: Readonly<Record<string, { readonly health: number; readonly armor: number; readonly alive: boolean }>>;
  readonly lastHitZone: HitZone | null;
  /** Kills by the local player. */
  readonly kills: number;
  /** Total bullet impacts recorded (including ones already dropped from the ring buffer). */
  readonly impacts: number;
}

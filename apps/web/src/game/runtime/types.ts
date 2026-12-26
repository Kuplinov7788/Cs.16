import type { BombStatus, BuyRefusal, MatchPhase, RoundEndReason, RoundResult } from '@tactical/game-logic';
import type {
  AudioConfig,
  Bombsite,
  BuyCategoryId,
  BuyItemId,
  EconomyConfig,
  HitZone,
  MatchRulesConfig,
  MovementInput,
  Stance,
  SurfaceMaterial,
  GrenadeEffect,
  Team,
  Vec3,
  WeaponId,
  WeaponInput,
  WeaponSlot,
} from '@tactical/shared';

/** Free practice (targets stand up again) or rounds against the targets (D-034). */
export type GameMode = 'training' | 'rounds';
export const GAME_MODES: readonly GameMode[] = ['training', 'rounds'];

/** Round panel of the HUD, from the player's point of view (rounds mode only). */
/** The bomb as the HUD shows it (rounds on a map with bombsites, D-035). */
export interface BombHud {
  readonly status: BombStatus;
  /** The player carries it. */
  readonly carried: boolean;
  /** Site it was planted on. */
  readonly siteId: string | null;
  /** Site the player stands on while carrying it (the plant hint). */
  readonly onSite: string | null;
  /** Plant progress 0 … 1 while the button is held on a site, otherwise null. */
  readonly plantProgress: number | null;
  /** Full fuse, s (`secondsLeft` counts it down once planted). */
  readonly fuseSeconds: number;
}

/** A bombsite as drawn on the ground: the box and the floor height inside it (found with a ray). */
export interface BombsiteMarker {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly floorY: number;
  readonly sizeX: number;
  readonly sizeZ: number;
}

export interface RoundHud {
  readonly phase: MatchPhase;
  readonly round: number;
  readonly maxRounds: number;
  /** Whole seconds left in the phase, rounded up (changes once a second: few React renders). */
  readonly secondsLeft: number;
  readonly playerTeam: Team;
  readonly playerScore: number;
  readonly enemyScore: number;
  /** The last finished round: who won it, why, and whether that was the player's side. Null before the first. */
  readonly lastWinner: Team | null;
  readonly lastReason: RoundEndReason | null;
  readonly lastRoundWon: boolean | null;
  /** Once the match is over. */
  readonly matchResult: 'win' | 'loss' | 'draw' | null;
  /** Null without a bomb this round (no bombsites, or the player defends). */
  readonly bomb: BombHud | null;
  readonly economy: EconomyHud;
  /** The scoreboard while Tab is held, otherwise null. */
  readonly scoreboard: ScoreboardHud | null;
}

/** A category at the top of the buy menu (D-042): its number key opens it. */
export interface BuyMenuCategoryHud {
  readonly key: number;
  readonly id: BuyCategoryId;
}

/** One line of an open category of the buy menu (D-037, D-042). */
export interface BuyMenuItemHud {
  /** Number key that buys it. */
  readonly key: number;
  readonly id: BuyItemId;
  /** Weapon name from the runtime's own weapon set; null for equipment (the UI names it). */
  readonly name: string | null;
  readonly price: number;
  /** Why it cannot be bought now, or null. */
  readonly refusal: BuyRefusal | null;
}

/** The player's money and the buy menu (rounds mode, D-037). */
export interface EconomyHud {
  readonly money: number;
  /** Whole seconds of buying left while the player stands in a buy zone of its side; null otherwise. */
  readonly buySecondsLeft: number | null;
  readonly menuOpen: boolean;
  /** The open category (D-042); null at the top of the menu or while it is closed. */
  readonly category: BuyCategoryId | null;
  /** The categories while the menu is open at the top (empty otherwise). */
  readonly categories: readonly BuyMenuCategoryHud[];
  /** The lines of the open category, for the player's side (empty otherwise). */
  readonly items: readonly BuyMenuItemHud[];
  /** The last money earned and a counter that changes with every gain (the "+N" flash). */
  readonly lastGain: number;
  readonly gainSeq: number;
}

/** A line of the scoreboard: the player or a target, with this match's statistics. */
export interface ScoreboardRow {
  readonly id: string;
  readonly isPlayer: boolean;
  readonly team: Team;
  readonly kills: number;
  readonly deaths: number;
  readonly alive: boolean;
  /** Shown for the player's own side only. */
  readonly money: number | null;
}

export interface ScoreboardHud {
  readonly rows: readonly ScoreboardRow[];
}

/** A grenade going off, kept for the explosion effect (ring buffer, see `GameRuntime.getDetonations`). */
export interface DetonationEvent {
  readonly seq: number;
  readonly effect: GrenadeEffect;
  readonly point: Vec3;
  readonly tick: number;
  /** The bomb going off (a much bigger fireball, D-035). */
  readonly bomb: boolean;
}

/** Where the bomb lies in the world, for its model (written into a reused object, no allocation). */
export interface BombPose {
  /** On the ground (dropped or planted); false while carried or after it went off. */
  visible: boolean;
  /** Bottom centre of the bomb. */
  x: number;
  y: number;
  z: number;
  /** Planted (the light blinks while the fuse runs) or defused. */
  planted: boolean;
  /** Defused: the light shows green. */
  defused: boolean;
  /** Fuse left and its full length, s, while it ticks; null otherwise. */
  fuseLeft: number | null;
  fuseSeconds: number;
  /** Seconds since the last beep while the fuse ticks (the light blinks with the beeps, TASK 016); null otherwise. */
  beepAge: number | null;
  /** Time from that beep to the next one, s. */
  beepPeriod: number;
}

export const createBombPose = (): BombPose => ({
  visible: false,
  x: 0,
  y: 0,
  z: 0,
  planted: false,
  defused: false,
  fuseLeft: null,
  fuseSeconds: 1,
  beepAge: null,
  beepPeriod: 1,
});

/**
 * Something that makes a sound (TASK 016, D-041). The runtime only records what happened; the browser layer turns it
 * into audio (`game/audio`), tests read it without any audio.
 */
export type SoundCue =
  /** The player's own footstep; `loudness` 0–1 grows with speed. */
  | { readonly kind: 'footstep'; readonly surface: SurfaceMaterial; readonly loudness: number }
  | { readonly kind: 'jump' }
  | { readonly kind: 'land'; readonly surface: SurfaceMaterial; readonly loudness: number }
  /** A gun's report (`WEAPON_SOUNDS`). */
  | { readonly kind: 'shot'; readonly weaponId: WeaponId }
  /** The trigger pulled on an empty gun with nothing to reload. */
  | { readonly kind: 'dryFire' }
  | { readonly kind: 'reload'; readonly weaponId: WeaponId; readonly phase: 'start' | 'end' }
  /** A weapon is drawn (switch, or the next one after the last grenade). */
  | { readonly kind: 'draw'; readonly weaponId: WeaponId }
  | { readonly kind: 'zoom' }
  | { readonly kind: 'swing'; readonly heavy: boolean }
  /** A bullet hits the world (at the hit point; `null` surface: a surface without a material). */
  | { readonly kind: 'impact'; readonly surface: SurfaceMaterial | null }
  /** A bullet or knife hits a target (the player's confirmation): armor or a helmet took part of it. */
  | { readonly kind: 'hit'; readonly zone: HitZone; readonly armored: boolean; readonly killed: boolean }
  | { readonly kind: 'pin' }
  | { readonly kind: 'throw' }
  /** A thrown grenade or the dropped bomb bounces off something. */
  | { readonly kind: 'bounce' }
  | { readonly kind: 'detonation'; readonly effect: GrenadeEffect; readonly bomb: boolean }
  | { readonly kind: 'plantStart' }
  | { readonly kind: 'planted' }
  | { readonly kind: 'beep' }
  | { readonly kind: 'bombDrop' }
  | { readonly kind: 'bombPickup' }
  /** A new round (the freeze time begins). */
  | { readonly kind: 'roundStart' }
  /** The freeze time is over. */
  | { readonly kind: 'roundLive' }
  | { readonly kind: 'roundEnd'; readonly won: boolean }
  /** `won` is null for a draw. */
  | { readonly kind: 'matchEnd'; readonly won: boolean | null }
  | { readonly kind: 'buy' }
  /** A purchase was refused (money, already owned, …). */
  | { readonly kind: 'buyDenied' }
  | { readonly kind: 'buyMenu'; readonly open: boolean };

export type SoundKind = SoundCue['kind'];

export type SoundEvent = SoundCue & {
  /** 1, 2, 3, … in the order they happened. */
  readonly seq: number;
  readonly tick: number;
  /** Where in the world; null for the player's own sounds and signals (heard in the head, not placed). */
  readonly position: Vec3 | null;
};

/** Anything that can feed player input into the runtime (keyboard/mouse, scripted tests, network replay). */
export interface InputSource {
  /** Mouse movement since the previous call, pixels. */
  consumeLookDelta(): { dx: number; dy: number };
  /** Movement input for one fixed tick. Consumes edge-triggered presses (jump). */
  sampleMovement(yaw: number): MovementInput;
  /** Weapon input for one fixed tick. Consumes edge-triggered presses (fire, reload, slots). */
  sampleWeapon(): WeaponInput;
  /** Menus for one fixed tick: the buy menu key (edge) and the scoreboard key (held). */
  sampleUi(): UiInput;
}

/** Menu keys of one tick (D-037). While the buy menu is open the number keys buy instead of switching weapons. */
export interface UiInput {
  readonly buyMenuPressed: boolean;
  readonly scoreboard: boolean;
}

export const EMPTY_UI_INPUT: UiInput = Object.freeze({ buyMenuPressed: false, scoreboard: false });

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
  /** Field of view the camera should move to, degrees (the scope zooms it; the renderer smooths it). */
  fov: number;
}

/** What the first-person weapon model shows this frame (written into a reused object, no allocation). */
export interface ViewmodelState {
  /** The weapon in hand: its model is `VIEWMODEL_FOR_WEAPON[weaponId]` (D-042). */
  weaponId: WeaponId | null;
  /** Draw progress after a switch: 0 → 1 (1 = ready). */
  deploy: number;
  /** Reload progress 0 → 1, or null while not reloading. */
  reload: number | null;
  /** Seconds since the last shot or knife strike (interpolated), Infinity before the first. */
  attackAge: number;
  /** The last knife strike was the heavy one. */
  heavyAttack: boolean;
  /** View recoil, radians (the model kicks with it). */
  recoilPitch: number;
  /** Looking through the scope: the model is hidden. */
  scoped: boolean;
  /** Bomb plant progress 0 → 1 while planting, otherwise null. */
  plant: number | null;
  /** Metres walked on the ground (interpolated): phase of the walking bob. */
  walkDistance: number;
  /** Horizontal speed / run speed, 0 … 1. */
  speedRatio: number;
  grounded: boolean;
}

export const createViewmodelState = (): ViewmodelState => ({
  weaponId: null,
  deploy: 1,
  reload: null,
  attackAge: Number.POSITIVE_INFINITY,
  heavyAttack: false,
  recoilPitch: 0,
  scoped: false,
  plant: null,
  walkDistance: 0,
  speedRatio: 0,
  grounded: true,
});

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
  /** The active weapon has a magazine (false for the knife: no ammo counter). */
  readonly usesAmmo: boolean;
  /** Looking through a scope (scope overlay instead of the crosshair; pushed immediately on change). */
  readonly scoped: boolean;
  /** Grenades of the held type, or null when not holding a grenade. */
  readonly grenadeCount: number | null;
  /** Rounds per press of a burst weapon (the HUD shows "×3"), otherwise null (D-042). */
  readonly burstShots: number | null;
  /** Last target hit (rounded), or null before the first hit. */
  readonly lastHitDamage: number | null;
  readonly lastHitDistance: number | null;
  readonly lastHitZone: HitZone | null;
  /** Current state of the last target hit (it updates when the target respawns), or null. */
  readonly lastTargetId: string | null;
  readonly lastTargetHealth: number | null;
  readonly lastTargetArmor: number | null;
  /** Round panel, or null in free practice. */
  readonly round: RoundHud | null;
}

/** Weapon values the e2e test needs (read from the running game, never copied: BR-024). */
export interface DebugWeaponConfig {
  readonly id: string;
  readonly name: string;
  readonly kind: 'firearm' | 'melee' | 'grenade' | 'bomb';
  readonly slot: WeaponSlot;
  /** Firearms only (0 for melee weapons). */
  readonly magazineSize: number;
  readonly reserveAmmo: number;
  readonly reloadSeconds: number;
  readonly fireIntervalSeconds: number;
  /** Scope FOV levels, degrees (empty without a scope). */
  readonly scopeFovs: readonly number[];
  /** Melee: light / heavy strike reach and damage (0 for firearms). */
  readonly lightRange: number;
  readonly lightDamage: number;
  readonly heavyDamage: number;
  /** Grenades: effect and how many are carried (null / 0 otherwise). */
  readonly effect: string | null;
  readonly maxCarry: number;
  /** Firearms: pellets per shell (1 for a bullet; 0 for other weapons) and rounds per press of a burst (null without), D-042. */
  readonly pellets: number;
  readonly burstShots: number | null;
}

/** Configuration the runtime actually uses, exposed to the `?debug=1` hook so e2e tests do not copy it. */
export interface DebugConfig {
  readonly loadout: readonly DebugWeaponConfig[];
  /** Every weapon of the runtime's own set, the ones that can be bought too (D-042). */
  readonly arsenal: readonly DebugWeaponConfig[];
  /** Sound settings (TASK 016): default volume, the menu duck, stride, bomb beeps. */
  readonly audio: AudioConfig;
  readonly walkSpeed: number;
  readonly runSpeed: number;
  readonly capsuleRadius: number;
  readonly standingEyeHeight: number;
  readonly crouchingEyeHeight: number;
  readonly pitchLimitDeg: number;
  /** View turn per mouse pixel with the current sensitivity, radians (unscoped). */
  readonly lookRadiansPerPixel: number;
  readonly targetRespawnSeconds: number;
  readonly baseFovDeg: number;
  readonly mode: GameMode;
  /** The map being played and its spawn points (`team` null: either side), D-038. */
  readonly mapId: string;
  readonly spawns: readonly { readonly team: Team | null; readonly position: Vec3; readonly yaw: number }[];
  /** Match rules in rounds mode, null in free practice. */
  readonly rules: MatchRulesConfig | null;
  /** World centre of each target's head hitbox (e2e aims at it). */
  readonly targetHeads: Readonly<Record<string, Vec3>>;
  /** Bomb sites of the map (D-035). */
  readonly bombsites: readonly Bombsite[];
  /** The round's bomb, when rounds are played with one. */
  readonly bomb: {
    readonly id: WeaponId;
    readonly slot: WeaponSlot;
    readonly plantSeconds: number;
    readonly fuseSeconds: number;
    readonly explosionRadius: number;
    readonly pickupRadius: number;
    readonly pickupDelaySeconds: number;
  } | null;
  /**
   * Rounds mode: the money rules, the buy menu and the buy zones (D-037); null in practice. Each item of the menu with
   * its category and the number keys that buy it (category key, then the item's key for each side, null if that side
   * cannot buy it — D-042).
   */
  readonly economy: {
    readonly config: EconomyConfig;
    readonly menu: readonly {
      readonly id: BuyItemId;
      readonly price: number;
      readonly category: BuyCategoryId;
      readonly categoryKey: number;
      readonly keys: Readonly<Record<Team, number | null>>;
    }[];
    readonly buyZones: readonly { readonly team: Team; readonly center: Vec3; readonly size: Vec3 }[];
  } | null;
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
    readonly zoomLevel: number;
  } | null;
  /** Target field of view, degrees (base or the scope level). */
  readonly fov: number;
  /** Knife strikes made (hit or miss). */
  readonly strikes: number;
  /** Grenades left per type, thrown so far, flying now, gone off per effect, smoke clouds standing. */
  readonly grenades: Readonly<Partial<Record<WeaponId, number>>>;
  readonly grenadesThrown: number;
  readonly grenadesInFlight: number;
  readonly detonations: Readonly<Record<GrenadeEffect, number>>;
  readonly smokes: number;
  /** Flash blindness now, 0 … 1 (white screen opacity). */
  readonly flashAmount: number;
  /** How many sounds of each kind were made (TASK 016). */
  readonly sounds: Readonly<Partial<Record<SoundKind, number>>>;
  /** Rounds mode: the match as the rules see it (score by squad, the player is squad 0); null in free practice. */
  readonly match: {
    readonly phase: MatchPhase;
    readonly round: number;
    readonly ticksLeft: number;
    readonly secondsLeft: number;
    readonly score: readonly [number, number];
    readonly swapped: boolean;
    readonly playerTeam: Team;
    readonly lastResult: RoundResult | null;
    readonly winner: 0 | 1 | null;
  } | null;
  /** The round's bomb (D-035); null without one. */
  readonly bomb: {
    readonly status: BombStatus;
    readonly holderId: string | null;
    readonly position: Vec3 | null;
    readonly siteId: string | null;
    readonly plantProgress: number;
  } | null;
  /** Rounds mode: money, equipment, losses in a row per squad, buying, menus and match statistics (D-037). */
  readonly economy: {
    readonly money: number;
    readonly armor: number;
    readonly helmet: boolean;
    readonly lossStreak: readonly [number, number];
    /** In a buy zone during the buy time. */
    readonly canBuy: boolean;
    readonly menuOpen: boolean;
    /** The open category of the buy menu (null at its top). */
    readonly menuCategory: BuyCategoryId | null;
    readonly scoreboardOpen: boolean;
    readonly purchases: number;
    readonly matchKills: number;
    readonly targetDeaths: Readonly<Record<string, number>>;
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

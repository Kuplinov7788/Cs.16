import type { SurfaceMaterial } from '../types/map.ts';
import type { WeaponId } from './weapons.ts';

/**
 * Sound (TASK 016, D-041). Every sound is synthesised in the browser from these numbers (Web Audio oscillators and
 * noise): there are no recorded files, so nothing is copied from another game (D-009).
 */

/** One weapon's report: a noise crack, a falling low thump and an optional echo tail. */
export interface ShotSound {
  /** Centre of the band-passed noise crack, Hz. */
  readonly crackHz: number;
  /** How long the crack takes to die away, s. */
  readonly crackSeconds: number;
  /** Start pitch of the thump (it falls to a quarter), Hz. */
  readonly thumpHz: number;
  readonly thumpSeconds: number;
  /** Low-passed noise after the shot (the street answering), s; 0 = none. */
  readonly tailSeconds: number;
  /** Loudness relative to the other shots, 0–1. */
  readonly volume: number;
}

/** What a footstep, a landing or a bullet sounds like on a surface. */
export interface SurfaceSound {
  /** Centre of the band-passed noise, Hz: sand is dull, metal rings. */
  readonly noiseHz: number;
  /** Filter sharpness (Q): higher rings more. */
  readonly resonance: number;
  readonly decaySeconds: number;
  readonly volume: number;
}

export interface AudioConfig {
  /** Master volume of a new player, 0–1 (the setting, `UserSettings.volume`). */
  readonly defaultVolume: number;
  /** Step of the volume slider. */
  readonly volumeStep: number;
  /** While the menu is open the game goes on (D-027, D-034) but quieter: the volume is multiplied by this, 0–1. */
  readonly menuVolumeScale: number;
  /** Most sounds playing at once; beyond it new sounds are skipped, except the important ones (blasts, the bomb, round signals). */
  readonly maxVoices: number;
  /** Sound events the runtime keeps for the browser to collect once a frame (ring buffer). */
  readonly soundBuffer: number;
  /** Distance fall-off of sounds in the world (inverse model): full volume up to `refDistance`, m. */
  readonly refDistance: number;
  /** Beyond this nothing gets quieter, m. */
  readonly maxDistance: number;
  readonly rolloff: number;
  /** Footsteps: one per this much ground covered, m. */
  readonly strideMeters: number;
  /** Slower than this (sneaking, crouching, stopping) makes no footsteps, m/s. */
  readonly footstepMinSpeed: number;
  /** Falling faster than this when touching down makes a landing sound, m/s. */
  readonly landMinSpeed: number;
  /** A grenade whose velocity changes by more than this in one tick has bounced (gravity alone is ~0.15), m/s. */
  readonly bounceMinSpeedChange: number;
  /** Planted bomb: a beep every `slowSeconds` right after the plant, every `fastSeconds` at the end of the fuse. */
  readonly bombBeep: { readonly slowSeconds: number; readonly fastSeconds: number };
}

export const DEFAULT_AUDIO_CONFIG: AudioConfig = Object.freeze({
  defaultVolume: 0.7,
  volumeStep: 0.05,
  menuVolumeScale: 0.25,
  maxVoices: 24,
  soundBuffer: 128,
  refDistance: 3,
  maxDistance: 60,
  rolloff: 1.1,
  strideMeters: 1.6,
  footstepMinSpeed: 2.5,
  landMinSpeed: 3,
  bounceMinSpeedChange: 1.5,
  bombBeep: Object.freeze({ slowSeconds: 1, fastSeconds: 0.2 }),
});

/**
 * Every weapon's report. Typed by weapon id, so a new weapon (TASK 017) does not compile without its sound.
 * Knife, grenades and the bomb make no report (they have swing, throw and blast sounds of their own).
 */
export const WEAPON_SOUNDS: Readonly<Record<WeaponId, ShotSound | null>> = Object.freeze({
  lochin_ar7: Object.freeze({ crackHz: 1900, crackSeconds: 0.09, thumpHz: 150, thumpSeconds: 0.12, tailSeconds: 0.35, volume: 0.8 }),
  burgut_sr1: Object.freeze({ crackHz: 1300, crackSeconds: 0.16, thumpHz: 95, thumpSeconds: 0.22, tailSeconds: 0.9, volume: 1 }),
  qalqon_p9: Object.freeze({ crackHz: 2600, crackSeconds: 0.06, thumpHz: 210, thumpSeconds: 0.08, tailSeconds: 0.2, volume: 0.6 }),
  tig_knife: null,
  guldurak_he: null,
  chaqin_fb: null,
  tuman_sg: null,
  zilzila_z1: null,
  // TASK 017 (D-042): small guns crack high and short, big ones thump low and ring longer.
  uchqun_p3: Object.freeze({ crackHz: 2500, crackSeconds: 0.055, thumpHz: 220, thumpSeconds: 0.07, tailSeconds: 0.18, volume: 0.55 }),
  bars_d50: Object.freeze({ crackHz: 1700, crackSeconds: 0.1, thumpHz: 120, thumpSeconds: 0.16, tailSeconds: 0.45, volume: 0.85 }),
  shamol_s5: Object.freeze({ crackHz: 2800, crackSeconds: 0.05, thumpHz: 240, thumpSeconds: 0.06, tailSeconds: 0.2, volume: 0.55 }),
  boron_s9: Object.freeze({ crackHz: 2300, crackSeconds: 0.06, thumpHz: 190, thumpSeconds: 0.08, tailSeconds: 0.25, volume: 0.62 }),
  tofon_d12: Object.freeze({ crackHz: 900, crackSeconds: 0.14, thumpHz: 85, thumpSeconds: 0.2, tailSeconds: 0.6, volume: 0.95 }),
  sunqor_m4: Object.freeze({ crackHz: 2100, crackSeconds: 0.08, thumpHz: 165, thumpSeconds: 0.11, tailSeconds: 0.32, volume: 0.75 }),
  kalxat_sr2: Object.freeze({ crackHz: 1600, crackSeconds: 0.12, thumpHz: 115, thumpSeconds: 0.16, tailSeconds: 0.7, volume: 0.85 }),
  ajdar_mg1: Object.freeze({ crackHz: 1500, crackSeconds: 0.1, thumpHz: 110, thumpSeconds: 0.14, tailSeconds: 0.45, volume: 0.85 }),
});

export const SURFACE_SOUNDS: Readonly<Record<SurfaceMaterial, SurfaceSound>> = Object.freeze({
  sand: Object.freeze({ noiseHz: 700, resonance: 0.7, decaySeconds: 0.09, volume: 0.45 }),
  concrete: Object.freeze({ noiseHz: 1500, resonance: 1.2, decaySeconds: 0.06, volume: 0.5 }),
  wood: Object.freeze({ noiseHz: 420, resonance: 3, decaySeconds: 0.1, volume: 0.55 }),
  metal: Object.freeze({ noiseHz: 2400, resonance: 9, decaySeconds: 0.18, volume: 0.5 }),
});

/**
 * Seconds from one bomb beep to the next, `fuseLeft` seconds before the blast: slow after the plant, linearly faster
 * towards the end (the bomb's light blinks with it).
 */
export const bombBeepPeriod = (fuseLeft: number, fuseSeconds: number, config: AudioConfig = DEFAULT_AUDIO_CONFIG): number => {
  const k = Math.min(1, Math.max(0, fuseLeft / Math.max(fuseSeconds, 1e-6)));
  const { slowSeconds, fastSeconds } = config.bombBeep;
  return fastSeconds + (slowSeconds - fastSeconds) * k;
};

const unit = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;
const positive = (v: number) => Number.isFinite(v) && v > 0;

/** Returns human-readable problems (empty = valid). */
export const validateAudioConfig = (c: AudioConfig, weapons: Readonly<Record<WeaponId, ShotSound | null>> = WEAPON_SOUNDS): string[] => {
  const problems: string[] = [];
  if (!unit(c.defaultVolume)) problems.push('defaultVolume must be within 0–1');
  if (!(positive(c.volumeStep) && c.volumeStep <= 1)) problems.push('volumeStep must be within (0, 1]');
  if (!unit(c.menuVolumeScale)) problems.push('menuVolumeScale must be within 0–1');
  if (!(Number.isInteger(c.maxVoices) && c.maxVoices >= 1)) problems.push('maxVoices must be a whole number ≥ 1');
  if (!(Number.isInteger(c.soundBuffer) && c.soundBuffer >= 16)) problems.push('soundBuffer must be a whole number ≥ 16');
  if (!(positive(c.refDistance) && c.maxDistance > c.refDistance)) problems.push('distances: 0 < refDistance < maxDistance');
  if (!positive(c.rolloff)) problems.push('rolloff must be positive');
  if (!positive(c.strideMeters)) problems.push('strideMeters must be positive');
  if (!(Number.isFinite(c.footstepMinSpeed) && c.footstepMinSpeed >= 0)) problems.push('footstepMinSpeed must not be negative');
  if (!positive(c.landMinSpeed)) problems.push('landMinSpeed must be positive');
  if (!positive(c.bounceMinSpeedChange)) problems.push('bounceMinSpeedChange must be positive');
  if (!(positive(c.bombBeep.fastSeconds) && c.bombBeep.slowSeconds >= c.bombBeep.fastSeconds)) {
    problems.push('bombBeep: 0 < fastSeconds ≤ slowSeconds');
  }
  for (const [id, s] of Object.entries(weapons)) {
    if (!s) continue;
    const ok = positive(s.crackHz) && positive(s.crackSeconds) && positive(s.thumpHz) && positive(s.thumpSeconds);
    if (!ok || !(s.tailSeconds >= 0) || !unit(s.volume)) problems.push(`${id}: shot sound needs positive pitches and times, volume 0–1`);
  }
  return problems;
};

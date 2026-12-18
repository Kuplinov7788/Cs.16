import { SURFACE_SOUNDS, WEAPON_SOUNDS, type ReadonlyVec3, type SurfaceMaterial } from '@tactical/shared';
import { hashUnit } from '@tactical/game-logic';
import type { SoundEvent } from '@/game/runtime/types';

/**
 * Sound design (TASK 016, D-041): what each sound event is made of. Pure data — no Web Audio here, so it runs and is
 * tested in Node; `SoundEngine` turns a recipe into oscillators, noise and filters. Every sound is synthesised, nothing
 * is recorded or copied (D-009). Pitches in Hz, times in seconds, gains 0–1. The game's own numbers (weapon reports,
 * surfaces) come from `@tactical/shared` (`WEAPON_SOUNDS`, `SURFACE_SOUNDS`); the rest is timbre, like the colours
 * of a model (`viewmodelModel.ts`).
 */

export type Waveform = 'sine' | 'square' | 'triangle' | 'sawtooth';

export interface SoundFilter {
  readonly type: 'lowpass' | 'highpass' | 'bandpass';
  readonly hz: number;
  /** The cutoff glides here over the layer (a whoosh, a blast that darkens). */
  readonly hzEnd: number;
  readonly q: number;
}

export interface SoundLayer {
  /** White noise or an oscillator. */
  readonly source: 'noise' | Waveform;
  /** Oscillator pitch at the start and at the end of the layer, Hz (unused for noise). */
  readonly hz: number;
  readonly hzEnd: number;
  readonly filter: SoundFilter | null;
  /** Start after the event, s. */
  readonly delay: number;
  /** Rise to `gain`, s. */
  readonly attack: number;
  /** Exponential fade to silence after the attack, s. */
  readonly decay: number;
  readonly gain: number;
}

export interface SoundRecipe {
  readonly layers: readonly SoundLayer[];
  /** Loudness of the whole sound before the master volume, 0–1. */
  readonly gain: number;
  /** Played even when every voice is busy: blasts, the bomb, round signals. */
  readonly important: boolean;
  /** Placed in the world (panned, quieter with distance); null = the player's own sound, heard in the head. */
  readonly position: ReadonlyVec3 | null;
}

/** Fastest attack: a click without a pop. */
const SNAP = 0.002;

const layer = (source: SoundLayer['source'], hz: number, decay: number, gain: number, more: Partial<SoundLayer>): SoundLayer => ({
  source,
  hz,
  hzEnd: hz,
  filter: null,
  delay: 0,
  attack: SNAP,
  decay,
  gain,
  ...more,
});

const tone = (wave: Waveform, hz: number, decay: number, gain: number, more: Partial<SoundLayer> = {}): SoundLayer =>
  layer(wave, hz, decay, gain, more);

const band = (type: SoundFilter['type'], hz: number, q: number, hzEnd = hz): SoundFilter => ({ type, hz, hzEnd, q });

const noise = (filter: SoundFilter, decay: number, gain: number, more: Partial<SoundLayer> = {}): SoundLayer =>
  layer('noise', 0, decay, gain, { filter, ...more });

/** A short tune: one note per pitch, `step` apart. */
const notes = (wave: Waveform, pitches: readonly number[], step: number, decay: number, gain: number): SoundLayer[] =>
  pitches.map((hz, i) => tone(wave, hz, decay, gain, { delay: i * step }));

/**
 * The same sound twice is never quite the same: a pitch factor within ±`amount`, from the event's seq (deterministic,
 * like the weapon spread — D-028).
 */
export const variation = (seq: number, salt: number, amount: number): number => 1 + amount * (2 * hashUnit(seq, 0, salt) - 1);

/** Footsteps are quieter than everything else: the player hears his own feet all the time. */
const FOOTSTEP_GAIN = 0.55;
const FOOTSTEP_VARIATION = 0.12;
const SHOT_VARIATION = 0.04;
const IMPACT_VARIATION = 0.1;
/** Notes of the round and match tunes (equal temperament). */
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;
const A4 = 440;
const G4 = 392;
const EB4 = 311.13;
const E4 = 329.63;
const C4 = 261.63;
const G3 = 196;

const surfaceOf = (s: SurfaceMaterial | null) => SURFACE_SOUNDS[s ?? 'concrete'];

const recipe = (layers: readonly SoundLayer[], gain: number, more: Partial<Pick<SoundRecipe, 'important' | 'position'>> = {}): SoundRecipe => ({
  layers,
  gain,
  important: more.important ?? false,
  position: more.position ?? null,
});

/** The sound of an event, or null when it makes none (a knife or a grenade has no gun report). */
export const soundRecipe = (event: SoundEvent): SoundRecipe | null => {
  const at = event.position;
  switch (event.kind) {
    case 'footstep': {
      const s = SURFACE_SOUNDS[event.surface];
      const v = variation(event.seq, 1, FOOTSTEP_VARIATION);
      return recipe(
        [noise(band('bandpass', s.noiseHz * v, s.resonance), s.decaySeconds, 1), tone('sine', 110 * v, 0.045, 0.5, { hzEnd: 55 })],
        s.volume * FOOTSTEP_GAIN * (0.4 + 0.6 * event.loudness),
        { position: at },
      );
    }
    case 'jump':
      return recipe([noise(band('bandpass', 900, 0.8), 0.06, 0.6), tone('sine', 140, 0.05, 0.4, { hzEnd: 90 })], 0.25, { position: at });
    case 'land': {
      const s = SURFACE_SOUNDS[event.surface];
      return recipe(
        [noise(band('bandpass', s.noiseHz * 0.75, s.resonance), s.decaySeconds * 1.8, 1), tone('sine', 90, 0.12, 0.8, { hzEnd: 40 })],
        s.volume * (0.5 + 0.5 * event.loudness) * 0.8,
        { position: at },
      );
    }
    case 'shot': {
      const w = WEAPON_SOUNDS[event.weaponId];
      if (!w) return null;
      const v = variation(event.seq, 2, SHOT_VARIATION);
      const layers = [
        noise(band('bandpass', w.crackHz * v, 0.9), w.crackSeconds, 1, { attack: 0.001 }),
        noise(band('highpass', w.crackHz * 1.8, 0.7), w.crackSeconds * 0.5, 0.5, { attack: 0.0005 }),
        tone('sine', w.thumpHz * v, w.thumpSeconds, 0.9, { hzEnd: w.thumpHz / 4, attack: 0.001 }),
      ];
      if (w.tailSeconds > 0) layers.push(noise(band('lowpass', 900, 0.7, 300), w.tailSeconds, 0.22, { delay: 0.03, attack: 0.04 }));
      return recipe(layers, w.volume, { position: at });
    }
    case 'dryFire':
      return recipe([tone('square', 2400, 0.018, 0.5, { hzEnd: 1700 }), noise(band('highpass', 3500, 0.7), 0.012, 0.4)], 0.25, { position: at });
    case 'reload':
      return event.phase === 'start'
        ? recipe([noise(band('bandpass', 1600, 3), 0.06, 0.7), tone('square', 650, 0.03, 0.35, { delay: 0.02 })], 0.3, { position: at })
        : recipe([tone('square', 900, 0.025, 0.4), noise(band('bandpass', 2600, 5), 0.05, 0.8, { delay: 0.07 })], 0.35, { position: at });
    case 'draw':
      return recipe(
        [noise(band('bandpass', 2800, 1.5, 4200), 0.12, 0.6, { attack: 0.04 }), tone('square', 1300, 0.02, 0.35, { delay: 0.12 })],
        0.22,
        { position: at },
      );
    case 'zoom':
      return recipe([tone('sine', 1800, 0.03, 0.6, { hzEnd: 2300 }), noise(band('bandpass', 4000, 4), 0.015, 0.3)], 0.18, { position: at });
    case 'swing':
      return event.heavy
        ? recipe([noise(band('bandpass', 380, 1.2, 1800), 0.26, 1, { attack: 0.08 })], 0.4, { position: at })
        : recipe([noise(band('bandpass', 600, 1.2, 2600), 0.16, 1, { attack: 0.05 })], 0.3, { position: at });
    case 'impact': {
      const s = surfaceOf(event.surface);
      const v = variation(event.seq, 3, IMPACT_VARIATION);
      return recipe(
        [noise(band('bandpass', s.noiseHz * 1.5 * v, s.resonance * 1.5), s.decaySeconds * 1.3, 1, { attack: 0.001 }), noise(band('highpass', 4000, 0.7), 0.02, 0.5)],
        s.volume * 0.9,
        { position: at },
      );
    }
    case 'hit': {
      // The player's confirmation: a ping off a helmet or a vest, a crack on a bare head, a dull thud on the body.
      const layers = event.armored
        ? [tone('triangle', 2900, 0.14, 0.7, { hzEnd: 2600 }), noise(band('highpass', 5000, 0.7), 0.03, 0.4)]
        : event.zone === 'head'
          ? [tone('sine', 1600, 0.07, 0.6), noise(band('bandpass', 1200, 2), 0.05, 0.5)]
          : [noise(band('bandpass', 380, 1), 0.08, 1), tone('sine', 160, 0.06, 0.5, { hzEnd: 90 })];
      if (event.killed) layers.push(tone('sine', 520, 0.18, 0.5, { hzEnd: 260, delay: 0.04 }));
      return recipe(layers, 0.4, { position: at });
    }
    case 'pin':
      return recipe([tone('square', 3200, 0.012, 0.4), tone('triangle', 4200, 0.2, 0.25, { delay: 0.03 })], 0.25, { position: at });
    case 'throw':
      return recipe([noise(band('bandpass', 500, 1, 1600), 0.14, 1, { attack: 0.04 })], 0.3, { position: at });
    case 'bounce': {
      const v = variation(event.seq, 4, IMPACT_VARIATION);
      return recipe([tone('triangle', 820 * v, 0.06, 0.6, { hzEnd: 620 * v }), noise(band('bandpass', 1400, 3), 0.05, 0.5)], 0.45, { position: at });
    }
    case 'detonation': {
      const important = { important: true, position: at };
      if (event.effect === 'flash') {
        return recipe([noise(band('highpass', 2200, 0.7), 0.25, 1), noise(band('lowpass', 700, 0.7), 0.35, 0.7)], 0.85, important);
      }
      if (event.effect === 'smoke') {
        return recipe([tone('sine', 300, 0.06, 0.6, { hzEnd: 150 }), noise(band('bandpass', 2600, 0.5, 1600), 2.5, 1, { attack: 0.15 })], 0.35, important);
      }
      const crack = noise(band('highpass', 1800, 0.7), 0.08, 0.6);
      return event.bomb
        ? recipe(
            [
              noise(band('lowpass', 1100, 0.7, 80), 2.4, 1, { attack: 0.004 }),
              tone('sine', 55, 1.4, 1, { hzEnd: 18, attack: 0.004 }),
              noise(band('lowpass', 200, 0.7), 2.5, 0.6, { delay: 0.2, attack: 0.1 }),
              crack,
            ],
            1,
            important,
          )
        : recipe([noise(band('lowpass', 1400, 0.7, 120), 1.3, 1, { attack: 0.004 }), tone('sine', 80, 0.7, 1, { hzEnd: 28, attack: 0.004 }), crack], 1, important);
    }
    case 'plantStart':
      return recipe(notes('square', [1450, 1450, 1450], 0.13, 0.05, 0.5), 0.2, { position: at });
    case 'planted':
      return recipe([tone('square', 1200, 0.1, 0.6), tone('square', 1650, 0.14, 0.6, { delay: 0.16 })], 0.3, { important: true, position: at });
    case 'beep':
      return recipe([tone('square', 2050, 0.07, 0.7), tone('sine', 2050, 0.12, 0.3)], 0.4, { important: true, position: at });
    case 'bombDrop':
      return recipe([noise(band('lowpass', 500, 0.7), 0.12, 1), tone('triangle', 260, 0.08, 0.5, { hzEnd: 180 })], 0.35, { position: at });
    case 'bombPickup':
      return recipe([tone('square', 900, 0.05, 0.5, { hzEnd: 1400 }), noise(band('bandpass', 2000, 2), 0.04, 0.4)], 0.25, { position: at });
    case 'roundStart':
      return recipe(notes('triangle', [E5, 880], 0.14, 0.2, 0.7), 0.3, { important: true });
    case 'roundLive':
      return recipe(notes('triangle', [880, 1320], 0.1, 0.25, 0.7), 0.3, { important: true });
    case 'roundEnd':
      return recipe(notes('triangle', event.won ? [C5, E5, G5] : [G4, EB4, C4], 0.12, 0.38, 0.7), 0.32, { important: true });
    case 'matchEnd': {
      const tune = event.won === null ? [A4, A4] : event.won ? [C5, E5, G5, C6] : [G4, E4, C4, G3];
      return recipe(notes('triangle', tune, 0.16, 0.6, 0.7), 0.35, { important: true });
    }
    case 'buy':
      return recipe([tone('sine', 1250, 0.05, 0.6), tone('sine', 1875, 0.08, 0.6, { delay: 0.06 })], 0.25);
    case 'buyDenied':
      return recipe([tone('square', 170, 0.14, 0.6, { filter: band('lowpass', 900, 0.7) })], 0.22);
    case 'buyMenu':
      return recipe([tone('triangle', event.open ? 950 : 700, 0.04, 0.6)], 0.15);
    default: {
      const unhandled: never = event;
      return unhandled;
    }
  }
};

/** The volume slider plays this so the player hears the new level (not ducked by the menu). */
export const previewRecipe = (): SoundRecipe => recipe(notes('triangle', [880, 1320], 0.08, 0.12, 0.7), 0.4);

/** When the last layer of a recipe has faded out, s after the event. */
export const recipeDuration = (r: SoundRecipe): number => Math.max(0, ...r.layers.map((l) => l.delay + l.attack + l.decay));

import { describe, expect, it } from 'vitest';
import { SURFACE_SOUNDS, WEAPONS, WEAPON_SOUNDS, isFirearm, type Vec3 } from '@tactical/shared';
import type { SoundCue, SoundEvent, SoundKind } from '@/game/runtime/types';
import { previewRecipe, recipeDuration, soundRecipe, variation, type SoundRecipe } from './recipes';

/** One example of every sound cue: typed by kind, so a new kind does not compile until it is listed (and tested). */
const SAMPLES: { readonly [K in SoundKind]: Extract<SoundCue, { kind: K }> } = {
  footstep: { kind: 'footstep', surface: 'sand', loudness: 0.6 },
  jump: { kind: 'jump' },
  land: { kind: 'land', surface: 'wood', loudness: 0.8 },
  shot: { kind: 'shot', weaponId: 'lochin_ar7' },
  dryFire: { kind: 'dryFire' },
  reload: { kind: 'reload', weaponId: 'lochin_ar7', phase: 'start' },
  draw: { kind: 'draw', weaponId: 'qalqon_p9' },
  zoom: { kind: 'zoom' },
  swing: { kind: 'swing', heavy: false },
  impact: { kind: 'impact', surface: 'metal' },
  hit: { kind: 'hit', zone: 'chest', armored: false, killed: false },
  pin: { kind: 'pin' },
  throw: { kind: 'throw' },
  bounce: { kind: 'bounce' },
  detonation: { kind: 'detonation', effect: 'explosive', bomb: false },
  plantStart: { kind: 'plantStart' },
  planted: { kind: 'planted' },
  beep: { kind: 'beep' },
  bombDrop: { kind: 'bombDrop' },
  bombPickup: { kind: 'bombPickup' },
  roundStart: { kind: 'roundStart' },
  roundLive: { kind: 'roundLive' },
  roundEnd: { kind: 'roundEnd', won: true },
  matchEnd: { kind: 'matchEnd', won: null },
  buy: { kind: 'buy' },
  buyDenied: { kind: 'buyDenied' },
  buyMenu: { kind: 'buyMenu', open: true },
};

const event = (cue: SoundCue, seq = 1, position: Vec3 | null = null): SoundEvent => ({ ...cue, seq, tick: seq, position });
const of = (cue: SoundCue, seq = 1, position: Vec3 | null = null): SoundRecipe => {
  const r = soundRecipe(event(cue, seq, position));
  if (!r) throw new Error(`no sound for ${cue.kind}`);
  return r;
};
/** Filter centre of the first noise layer (the body of a step or an impact). */
const noiseHz = (r: SoundRecipe) => r.layers.find((l) => l.source === 'noise')!.filter!.hz;
/** Pitches of a tune, in order. */
const tune = (r: SoundRecipe) => [...r.layers].sort((a, b) => a.delay - b.delay).map((l) => l.hz);

describe('sound recipes (TASK 016, D-041)', () => {
  it('every sound event makes a sound that Web Audio can play: finite pitches, envelopes, gains', () => {
    for (const cue of Object.values(SAMPLES)) {
      const r = of(cue);
      expect(r.layers.length, cue.kind).toBeGreaterThan(0);
      expect(r.gain, cue.kind).toBeGreaterThan(0);
      expect(r.gain, cue.kind).toBeLessThanOrEqual(1);
      for (const l of r.layers) {
        expect(l.delay >= 0 && l.attack >= 0 && l.decay > 0, cue.kind).toBe(true);
        expect(l.gain > 0 && l.gain <= 1, cue.kind).toBe(true);
        if (l.source !== 'noise') expect(l.hz > 20 && l.hzEnd > 0, `${cue.kind} pitch`).toBe(true); // exponential ramps need > 0
        if (l.source === 'noise') expect(l.filter, `${cue.kind}: noise is always filtered`).not.toBeNull();
        if (l.filter) {
          expect(l.filter.hz > 20 && l.filter.hz < 20_000 && l.filter.hzEnd > 0 && l.filter.q > 0, `${cue.kind} filter`).toBe(true);
        }
      }
      expect(recipeDuration(r), cue.kind).toBeLessThan(3.5);
    }
    const p = previewRecipe();
    expect(p.position).toBeNull();
    expect(recipeDuration(p)).toBeLessThan(0.5);
  });

  it('only guns have a report: each from its WEAPON_SOUNDS entry, the sniper the longest, the pistol the shortest', () => {
    for (const w of Object.values(WEAPONS)) {
      const r = soundRecipe(event({ kind: 'shot', weaponId: w.id }));
      expect(r === null, w.id).toBe(!isFirearm(w));
      if (r) expect(r.gain).toBe(WEAPON_SOUNDS[w.id]!.volume);
    }
    const length = (id: 'lochin_ar7' | 'burgut_sr1' | 'qalqon_p9') => recipeDuration(of({ kind: 'shot', weaponId: id }));
    expect(length('burgut_sr1')).toBeGreaterThan(length('lochin_ar7'));
    expect(length('lochin_ar7')).toBeGreaterThan(length('qalqon_p9'));
  });

  it('a sound with a position is placed in the world there; the player\'s own sounds and signals play in the head', () => {
    const at = { x: 3, y: 0.2, z: -7 };
    for (const cue of Object.values(SAMPLES)) {
      const placed = of(cue, 1, at);
      if (cue.kind.startsWith('round') || cue.kind.startsWith('match') || cue.kind.startsWith('buy')) {
        expect(placed.position, `${cue.kind}: a signal is not placed`).toBeNull();
      } else {
        expect(placed.position, cue.kind).toEqual(at);
      }
      expect(of(cue).position, cue.kind).toBeNull();
    }
  });

  it('blasts, the bomb and round signals are important (never skipped); steps, shots and impacts are not', () => {
    const important = (Object.keys(SAMPLES) as SoundKind[]).filter((k) => of(SAMPLES[k]).important).sort();
    expect(important).toEqual(['beep', 'detonation', 'matchEnd', 'planted', 'roundEnd', 'roundLive', 'roundStart']);
    for (const effect of ['explosive', 'flash', 'smoke'] as const) {
      expect(of({ kind: 'detonation', effect, bomb: false }).important).toBe(true);
    }
  });

  it('footsteps: louder when running, the surface sets the colour (sand dull, metal rings), never twice the same', () => {
    const step = (loudness: number, surface: 'sand' | 'metal' = 'sand', seq = 1) => of({ kind: 'footstep', surface, loudness }, seq);
    expect(step(1).gain).toBeGreaterThan(step(0.4).gain);
    expect(step(1, 'metal').layers[0]!.filter!.q).toBeGreaterThan(step(1, 'sand').layers[0]!.filter!.q);
    expect(noiseHz(step(1, 'metal'))).toBeGreaterThan(noiseHz(step(1, 'sand')));
    expect(step(1, 'sand', 7)).toEqual(step(1, 'sand', 7)); // deterministic
    const centres = Array.from({ length: 20 }, (_, i) => noiseHz(step(1, 'sand', i + 1)));
    expect(new Set(centres).size).toBeGreaterThan(10);
    for (const hz of centres) expect(Math.abs(hz / SURFACE_SOUNDS.sand.noiseHz - 1)).toBeLessThanOrEqual(0.12 + 1e-9);
  });

  it('variation stays within ±amount and spreads over it', () => {
    const v = Array.from({ length: 500 }, (_, i) => variation(i, 1, 0.1));
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0.9);
    expect(Math.max(...v)).toBeLessThanOrEqual(1.1);
    expect(Math.min(...v)).toBeLessThan(0.92);
    expect(Math.max(...v)).toBeGreaterThan(1.08);
  });

  it('a bullet hit: a ping on armor, a crack on a bare head, a thud on the body; a kill adds a falling tone', () => {
    const hit = (zone: 'head' | 'chest', armored: boolean, killed = false) => of({ kind: 'hit', zone, armored, killed });
    expect(hit('head', true).layers[0]!.source).toBe('triangle');
    expect(hit('head', false).layers[0]!.source).toBe('sine');
    expect(hit('chest', false).layers[0]!.source).toBe('noise');
    const kill = hit('chest', false, true);
    expect(kill.layers.length).toBe(hit('chest', false).layers.length + 1);
    const fall = kill.layers.at(-1)!;
    expect(fall.hzEnd).toBeLessThan(fall.hz);
  });

  it('round and match tunes rise when won and fall when lost; the bomb blast is longer than a grenade\'s', () => {
    const rising = (hz: number[]) => hz.every((h, i) => i === 0 || h > hz[i - 1]!);
    const falling = (hz: number[]) => hz.every((h, i) => i === 0 || h < hz[i - 1]!);
    expect(rising(tune(of({ kind: 'roundEnd', won: true })))).toBe(true);
    expect(falling(tune(of({ kind: 'roundEnd', won: false })))).toBe(true);
    expect(rising(tune(of({ kind: 'matchEnd', won: true })))).toBe(true);
    expect(falling(tune(of({ kind: 'matchEnd', won: false })))).toBe(true);
    const blast = (bomb: boolean) => recipeDuration(of({ kind: 'detonation', effect: 'explosive', bomb }));
    expect(blast(true)).toBeGreaterThan(blast(false));
  });

  it('impacts sound like the surface the bullet hit (a surface without a material: concrete)', () => {
    expect(noiseHz(of({ kind: 'impact', surface: 'metal' }, 5))).toBeGreaterThan(noiseHz(of({ kind: 'impact', surface: 'sand' }, 5)));
    expect(of({ kind: 'impact', surface: null }, 5)).toEqual(of({ kind: 'impact', surface: 'concrete' }, 5));
  });
});

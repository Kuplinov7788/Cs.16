import { describe, expect, it } from 'vitest';
import { DEFAULT_AUDIO_CONFIG } from '@tactical/shared';
import { VoicePool, listenerAxes, masterGain } from './mix';

describe('sound mixing (TASK 016, D-041)', () => {
  it('voices: at most `max` sounds at once; a finished one frees its voice; important sounds always play', () => {
    const pool = new VoicePool(3);
    expect(pool.admit(0, 1, false)).toBe(true);
    expect(pool.admit(0, 2, false)).toBe(true);
    expect(pool.admit(0, 3, false)).toBe(true);
    expect(pool.admit(0.5, 2, false)).toBe(false); // full
    expect(pool.admit(0.5, 4, true)).toBe(true); // a blast still plays…
    expect(pool.active(0.5)).toBe(4); // …and takes a voice
    expect(pool.admit(1.5, 2, false)).toBe(false); // the first ended at 1: 3 still playing
    expect(pool.active(2.5)).toBe(2);
    expect(pool.admit(2.5, 3, false)).toBe(true);
    pool.clear();
    expect(pool.active(0)).toBe(0);
  });

  it('master volume: the setting while playing, quieter with the menu open, 0–1 whatever is stored', () => {
    expect(masterGain(0.8, false)).toBeCloseTo(0.8, 9);
    expect(masterGain(0.8, true)).toBeCloseTo(0.8 * DEFAULT_AUDIO_CONFIG.menuVolumeScale, 9);
    expect(masterGain(0, false)).toBe(0);
    expect(masterGain(3, false)).toBe(1);
    expect(masterGain(-1, false)).toBe(0);
    expect(masterGain(Number.NaN, false)).toBe(0);
    expect(masterGain(1, true, { ...DEFAULT_AUDIO_CONFIG, menuVolumeScale: 0 })).toBe(0);
  });

  it('ears face where the camera looks (D-008: yaw 0 → -Z, positive yaw turns left, positive pitch looks up)', () => {
    const close = (v: { x: number; y: number; z: number }, x: number, y: number, z: number) => {
      expect(v.x).toBeCloseTo(x, 9);
      expect(v.y).toBeCloseTo(y, 9);
      expect(v.z).toBeCloseTo(z, 9);
    };
    let a = listenerAxes(0, 0);
    close(a.forward, 0, 0, -1);
    close(a.up, 0, 1, 0);
    a = listenerAxes(Math.PI / 2, 0); // turned left: facing -X
    close(a.forward, -1, 0, 0);
    a = listenerAxes(0, Math.PI / 2); // straight up: the top of the head faces +Z (backwards)
    close(a.forward, 0, 1, 0);
    close(a.up, 0, 0, 1);
    for (const [yaw, pitch] of [[0.3, -0.7], [-2.1, 1.2], [4, 0.1]] as const) {
      const { forward: f, up: u } = listenerAxes(yaw, pitch);
      expect(Math.hypot(f.x, f.y, f.z)).toBeCloseTo(1, 9);
      expect(Math.hypot(u.x, u.y, u.z)).toBeCloseTo(1, 9);
      expect(f.x * u.x + f.y * u.y + f.z * u.z).toBeCloseTo(0, 9);
      expect(u.y).toBeGreaterThan(0); // never upside down within ±89°
    }
  });
});

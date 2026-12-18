import { DEFAULT_AUDIO_CONFIG, clamp, type AudioConfig, type Vec3 } from '@tactical/shared';

/**
 * The mixing rules of the sound engine, without Web Audio (TASK 016, D-041): how many sounds at once, how loud,
 * which way the player's ears point. Tested in Node; `SoundEngine` only applies them.
 */

/**
 * At most `max` sounds play at once. A new sound beyond that is skipped (a spray does not drown the bomb),
 * except an important one (blasts, the bomb, round signals): it always plays and takes a voice too.
 */
export class VoicePool {
  private readonly max: number;
  /** When each playing voice ends (audio clock, s). */
  private ends: number[] = [];

  constructor(max: number) {
    this.max = max;
  }

  /** Voices still playing at `now`. */
  active(now: number): number {
    this.ends = this.ends.filter((end) => end > now);
    return this.ends.length;
  }

  /** Takes a voice from `now` until `until` if one is free or the sound is important; false = skip the sound. */
  admit(now: number, until: number, important: boolean): boolean {
    if (this.active(now) >= this.max && !important) return false;
    this.ends.push(until);
    return true;
  }

  clear(): void {
    this.ends = [];
  }
}

/** Master volume: the setting, quieter while the menu is open (the game goes on underneath it). */
export const masterGain = (volume: number, menuOpen: boolean, config: AudioConfig = DEFAULT_AUDIO_CONFIG): number =>
  (Number.isFinite(volume) ? clamp(volume, 0, 1) : 0) * (menuOpen ? config.menuVolumeScale : 1);

export interface ListenerAxes {
  readonly forward: Vec3;
  readonly up: Vec3;
}

/**
 * Where the player's ears point for a camera yaw and pitch (D-008: yaw 0 looks towards -Z, positive yaw turns left,
 * positive pitch looks up; the camera rotates yaw first, then pitch, no roll).
 */
export const listenerAxes = (yaw: number, pitch: number): ListenerAxes => {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  return {
    forward: { x: -sy * cp, y: sp, z: -cy * cp },
    up: { x: sy * sp, y: cp, z: cy * sp },
  };
};

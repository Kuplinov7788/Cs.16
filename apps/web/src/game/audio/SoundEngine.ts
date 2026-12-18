import { DEFAULT_AUDIO_CONFIG, type AudioConfig } from '@tactical/shared';
import type { CameraPose, SoundEvent, SoundKind } from '@/game/runtime/types';
import { VoicePool, listenerAxes, masterGain } from './mix';
import { previewRecipe, recipeDuration, soundRecipe, type SoundLayer, type SoundRecipe } from './recipes';

/** Length of the shared white-noise buffer, s (noise layers loop it from a random point). */
const NOISE_SECONDS = 1;
/** Envelopes fade to this instead of 0 (an exponential ramp cannot reach 0). */
const SILENT = 0.0001;
/** Sources stop this long after their envelope has faded. */
const TAIL = 0.02;
/** Volume and menu changes glide instead of clicking (time constant, s). */
const GLIDE = 0.04;
/** A soft limiter on everything: a blast next to a spray must not clip. */
const LIMITER = { threshold: -12, knee: 10, ratio: 4, attack: 0.003, release: 0.25 } as const;

export type SoundEngineState = AudioContextState | 'none';

/** What the e2e debug hook reads (`?debug=1`): the browser can play sounds, it cannot listen to them. */
export interface SoundStats {
  readonly state: SoundEngineState;
  /** Sounds started since the page loaded. */
  readonly played: number;
  /** Sounds not started: no running audio context yet, volume 0, or every voice busy. */
  readonly skipped: number;
  readonly byKind: Readonly<Partial<Record<SoundKind | 'preview', number>>>;
  /** Master gain now (volume × the menu). */
  readonly master: number;
  readonly voices: number;
}

/**
 * Turns sound events into Web Audio (TASK 016, D-041): every sound is built from oscillators and filtered noise
 * (`soundRecipe`), world sounds go through an equal-power panner with inverse distance fall-off, the player's own
 * sounds play in the head. No files, no AudioWorklet (a worklet module would need a CSP exception, D-032).
 *
 * Browsers start audio only after a user gesture: `unlock()` from a click creates (or resumes) the context. Before
 * that, events are counted as skipped and dropped — the game never waits for sound.
 */
export class SoundEngine {
  private readonly config: AudioConfig;
  private readonly voices: VoicePool;
  private ctx: AudioContext | null = null;
  /** Game sounds: volume × the menu duck. */
  private master: GainNode | null = null;
  /** The volume preview: volume only (the player is in the menu, he wants to hear the real level). */
  private ui: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume: number;
  private menuOpen = true;
  private played = 0;
  private skipped = 0;
  private readonly byKind: Partial<Record<SoundKind | 'preview', number>> = {};

  constructor(volume: number, config: AudioConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    this.volume = volume;
    this.voices = new VoicePool(config.maxVoices);
  }

  /** Call from a click or key press: creates the audio context the first time, resumes it after that. */
  unlock(): void {
    if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return;
    if (!this.ctx) this.create(new window.AudioContext());
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.applyGains();
  }

  /** The menu is open: the game goes on underneath, quieter (`menuVolumeScale`). */
  setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    this.applyGains();
  }

  /** The player's ears: at the camera, facing where it looks. Call once a frame. */
  setListener(pose: CameraPose): void {
    const listener = this.ctx?.listener;
    if (!listener) return;
    const { forward, up } = listenerAxes(pose.yaw, pose.pitch);
    if (listener.positionX) {
      listener.positionX.value = pose.x;
      listener.positionY.value = pose.y;
      listener.positionZ.value = pose.z;
      listener.forwardX.value = forward.x;
      listener.forwardY.value = forward.y;
      listener.forwardZ.value = forward.z;
      listener.upX.value = up.x;
      listener.upY.value = up.y;
      listener.upZ.value = up.z;
    } else {
      // Browsers without the AudioParam listener (older Firefox) still have the methods.
      listener.setPosition(pose.x, pose.y, pose.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  /** Plays the sound of a game event (if it makes one). */
  play(event: SoundEvent): void {
    const recipe = soundRecipe(event);
    if (recipe) this.start(recipe, event.kind, this.master, masterGain(this.volume, this.menuOpen, this.config));
  }

  /** A short tone at the chosen volume, for the volume slider. */
  preview(): void {
    this.start(previewRecipe(), 'preview', this.ui, masterGain(this.volume, false, this.config));
  }

  getStats(): SoundStats {
    const now = this.ctx?.currentTime ?? 0;
    return {
      state: this.ctx?.state ?? 'none',
      played: this.played,
      skipped: this.skipped,
      byKind: { ...this.byKind },
      master: masterGain(this.volume, this.menuOpen, this.config),
      voices: this.voices.active(now),
    };
  }

  /** Closes the audio context; a later `unlock()` makes a new one (React StrictMode mounts twice). */
  dispose(): void {
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.ui = null;
    this.noise = null;
    this.voices.clear();
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
  }

  private create(ctx: AudioContext): void {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMITER.threshold;
    limiter.knee.value = LIMITER.knee;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = LIMITER.attack;
    limiter.release.value = LIMITER.release;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(limiter);
    this.ui = ctx.createGain();
    this.ui.connect(limiter);
    const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1; // audio only: not game state (D-028)
    this.noise = noise;
    this.ctx = ctx;
    this.applyGains(true);
  }

  private applyGains(immediately = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.ui) return;
    const set = (param: AudioParam, value: number) => {
      if (immediately) param.value = value;
      else param.setTargetAtTime(value, ctx.currentTime, GLIDE);
    };
    set(this.master.gain, masterGain(this.volume, this.menuOpen, this.config));
    set(this.ui.gain, masterGain(this.volume, false, this.config));
  }

  private start(recipe: SoundRecipe, kind: SoundKind | 'preview', bus: GainNode | null, level: number): void {
    const ctx = this.ctx;
    const noise = this.noise;
    if (!ctx || !bus || !noise || ctx.state !== 'running' || level <= 0) {
      this.skipped++;
      return;
    }
    const t0 = ctx.currentTime;
    if (!this.voices.admit(t0, t0 + recipeDuration(recipe) + TAIL, recipe.important)) {
      this.skipped++;
      return;
    }
    this.played++;
    this.byKind[kind] = (this.byKind[kind] ?? 0) + 1;

    const voice = ctx.createGain();
    voice.gain.value = recipe.gain;
    let panner: PannerNode | null = null;
    if (recipe.position) {
      panner = this.createPanner(ctx, recipe.position);
      voice.connect(panner);
      panner.connect(bus);
    } else {
      voice.connect(bus);
    }
    let playing = recipe.layers.length;
    const finished = () => {
      if (--playing > 0) return;
      voice.disconnect();
      panner?.disconnect();
    };
    for (const l of recipe.layers) this.startLayer(ctx, noise, l, t0, voice, finished);
  }

  private createPanner(ctx: AudioContext, at: { readonly x: number; readonly y: number; readonly z: number }): PannerNode {
    const panner = ctx.createPanner();
    panner.panningModel = 'equalpower';
    panner.distanceModel = 'inverse';
    panner.refDistance = this.config.refDistance;
    panner.maxDistance = this.config.maxDistance;
    panner.rolloffFactor = this.config.rolloff;
    if (panner.positionX) {
      panner.positionX.value = at.x;
      panner.positionY.value = at.y;
      panner.positionZ.value = at.z;
    } else {
      panner.setPosition(at.x, at.y, at.z);
    }
    return panner;
  }

  private startLayer(ctx: AudioContext, noise: AudioBuffer, l: SoundLayer, t0: number, out: AudioNode, finished: () => void): void {
    const start = t0 + l.delay;
    const peak = start + l.attack;
    const end = peak + l.decay;

    let source: AudioScheduledSourceNode;
    let noiseSource: AudioBufferSourceNode | null = null;
    if (l.source === 'noise') {
      noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noise;
      noiseSource.loop = true;
      source = noiseSource;
    } else {
      const osc = ctx.createOscillator();
      osc.type = l.source;
      osc.frequency.setValueAtTime(l.hz, start);
      if (l.hzEnd !== l.hz) osc.frequency.exponentialRampToValueAtTime(l.hzEnd, end);
      source = osc;
    }

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(l.gain, peak);
    envelope.gain.exponentialRampToValueAtTime(SILENT, end);

    let filter: BiquadFilterNode | null = null;
    if (l.filter) {
      filter = ctx.createBiquadFilter();
      filter.type = l.filter.type;
      filter.Q.value = l.filter.q;
      filter.frequency.setValueAtTime(l.filter.hz, start);
      if (l.filter.hzEnd !== l.filter.hz) filter.frequency.exponentialRampToValueAtTime(l.filter.hzEnd, end);
      source.connect(filter);
      filter.connect(envelope);
    } else {
      source.connect(envelope);
    }
    envelope.connect(out);

    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      finished();
    };
    if (noiseSource) noiseSource.start(start, Math.random() * NOISE_SECONDS); // a different stretch of noise each time
    else source.start(start);
    source.stop(end + TAIL);
  }
}

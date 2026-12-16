/** Client rendering configuration (no gameplay effect). */
export interface RenderConfig {
  /** Vertical field of view without a scope, degrees. */
  readonly baseFovDeg: number;
  /** The camera's FOV follows a scope change at this rate (exponential, per second): a short zoom. */
  readonly zoomSharpness: number;
  /** Field of view of the first-person weapon model's own camera, degrees (independent of the zoom). */
  readonly viewmodelFovDeg: number;
  /** Weapon bob while walking: amplitude (m) and frequency (cycles per metre walked). */
  readonly viewmodelBobAmplitude: number;
  readonly viewmodelBobPerMeter: number;
  /** Muzzle flash on the weapon model, s. */
  readonly muzzleFlashSeconds: number;
  /** A flash blindness fades out over its last seconds (white screen opacity 1 → 0). */
  readonly flashFadeSeconds: number;
  /** Explosion effects kept for rendering (ring buffer) and how long each fireball lasts, s. */
  readonly maxExplosionEffects: number;
  readonly explosionSeconds: number;
  /** The bomb's fireball lasts longer (D-035), s. */
  readonly bombExplosionSeconds: number;
  /** "Bomb planted" stays in the middle of the screen this long after the plant, s. */
  readonly bombPlantedBannerSeconds: number;
  /** Puffs per smoke cloud, clouds drawn at once, grenades in the air drawn at once. */
  readonly smokePuffs: number;
  readonly maxSmokeClouds: number;
  readonly maxFlyingGrenades: number;
  /**
   * While the menu overlay is open the scene is only re-rendered this often (ms). The simulation keeps
   * its fixed tick rate; only rendering is throttled (BR-014).
   */
  readonly pausedFrameIntervalMs: number;
  /** Bullet impact marks kept in the scene (oldest are replaced). */
  readonly maxImpactMarks: number;
  /** Duration of a target's hit flash, s. */
  readonly targetHitFlashSeconds: number;
  /** A killed target folds down backwards over this time, s. */
  readonly targetFallSeconds: number;
  /** A respawned target swings back up over this time, s. */
  readonly targetRiseSeconds: number;
  /** Kill feed: entries shown at once (oldest drop out) and how long each stays, s. */
  readonly killFeedMaxEntries: number;
  readonly killFeedSeconds: number;
}

export const DEFAULT_RENDER_CONFIG: RenderConfig = Object.freeze({
  baseFovDeg: 75,
  zoomSharpness: 22,
  viewmodelFovDeg: 60,
  viewmodelBobAmplitude: 0.012,
  viewmodelBobPerMeter: 0.55,
  muzzleFlashSeconds: 0.05,
  flashFadeSeconds: 1.2,
  maxExplosionEffects: 8,
  explosionSeconds: 0.5,
  bombExplosionSeconds: 1.2,
  bombPlantedBannerSeconds: 3,
  smokePuffs: 18,
  maxSmokeClouds: 6,
  maxFlyingGrenades: 8,
  pausedFrameIntervalMs: 100,
  maxImpactMarks: 64,
  targetHitFlashSeconds: 0.15,
  targetFallSeconds: 0.35,
  targetRiseSeconds: 0.3,
  killFeedMaxEntries: 5,
  killFeedSeconds: 5,
});

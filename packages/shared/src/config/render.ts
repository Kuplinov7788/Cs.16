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
  pausedFrameIntervalMs: 100,
  maxImpactMarks: 64,
  targetHitFlashSeconds: 0.15,
  targetFallSeconds: 0.35,
  targetRiseSeconds: 0.3,
  killFeedMaxEntries: 5,
  killFeedSeconds: 5,
});

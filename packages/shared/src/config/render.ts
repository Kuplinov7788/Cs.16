/** Client rendering configuration (no gameplay effect). */
export interface RenderConfig {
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
  pausedFrameIntervalMs: 100,
  maxImpactMarks: 64,
  targetHitFlashSeconds: 0.15,
  targetFallSeconds: 0.35,
  targetRiseSeconds: 0.3,
  killFeedMaxEntries: 5,
  killFeedSeconds: 5,
});

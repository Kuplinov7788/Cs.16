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
}

export const DEFAULT_RENDER_CONFIG: RenderConfig = Object.freeze({
  pausedFrameIntervalMs: 100,
  maxImpactMarks: 64,
  targetHitFlashSeconds: 0.15,
});

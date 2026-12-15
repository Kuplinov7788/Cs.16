/** Training target (dummy) dimensions, m. One hitbox for now; head/body/legs come with TASK 007. */
export interface TargetConfig {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export const DEFAULT_TARGET_CONFIG: TargetConfig = Object.freeze({
  width: 0.5,
  height: 1.8,
  depth: 0.3,
});

import type { CharacterPhysicsConfig } from './physics.ts';

/** Rules every map is checked against, so movement and spawning work on it (`validateMapDefinition`, D-038). */
export interface MapRulesConfig {
  /**
   * A ledge is either a step (≤ the autostep height, walked onto) or an obstacle at least this high (jumped onto). In
   * between, the rounded bottom of the capsule half climbs it and rocks back and forth (BR-026), m.
   */
  readonly minObstacleHeight: number;
  /** Least distance between two spawn points: players spawning together must not stand inside each other, m. */
  readonly minSpawnSpacing: number;
  /** Faces closer than this count as touching (a box standing on another one, a step sunk into the floor), m. */
  readonly contactTolerance: number;
}

export const DEFAULT_MAP_RULES: MapRulesConfig = Object.freeze({
  minObstacleHeight: 0.5,
  minSpawnSpacing: 0.8,
  contactTolerance: 0.05,
});

/** Returns human-readable problems (empty = valid). */
export const validateMapRules = (rules: MapRulesConfig, character: CharacterPhysicsConfig): string[] => {
  const problems: string[] = [];
  if (!(rules.minObstacleHeight > character.autostepMaxHeight)) {
    problems.push('minObstacleHeight must be above the autostep height');
  }
  if (!(rules.minSpawnSpacing >= 2 * character.radius)) problems.push('minSpawnSpacing must keep two capsules apart');
  if (!(rules.contactTolerance > 0 && rules.contactTolerance < character.autostepMaxHeight)) {
    problems.push('contactTolerance must be positive and below the autostep height');
  }
  return problems;
};

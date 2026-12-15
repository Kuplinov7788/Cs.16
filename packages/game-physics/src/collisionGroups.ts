/**
 * Collision layers (D-019). Rapier interaction groups are 32-bit: the high 16 bits are the
 * memberships, the low 16 bits the filter. Two colliders (or a query and a collider) interact only if
 * each one's membership intersects the other's filter.
 */
export const CollisionLayer = {
  WORLD: 0,
  PLAYER: 1,
  HITBOX: 2,
  PROJECTILE: 3,
  TRIGGER: 4,
  DEBRIS: 5,
  /** Blocks players only (bullets and grenades pass): e.g. the stand of a training target. */
  PLAYER_CLIP: 6,
} as const;

export type CollisionLayerName = keyof typeof CollisionLayer;

export const layerMask = (layers: readonly CollisionLayerName[]): number =>
  layers.reduce((mask, layer) => mask | (1 << CollisionLayer[layer]), 0);

export const interactionGroups = (
  memberships: readonly CollisionLayerName[],
  filter: readonly CollisionLayerName[],
): number => (((layerMask(memberships) & 0xffff) << 16) | (layerMask(filter) & 0xffff)) >>> 0;

/** Ready-made groups for colliders and scene queries. */
export const CollisionGroups = {
  /** Static map geometry. */
  world: interactionGroups(['WORLD'], ['PLAYER', 'HITBOX', 'PROJECTILE', 'DEBRIS']),
  /**
   * Player movement capsule: blocked by the world and other players, detected by triggers, ignored by
   * bullets. Movement queries pass EXCLUDE_SENSORS, so triggers never block the capsule.
   */
  player: interactionGroups(['PLAYER'], ['WORLD', 'PLAYER', 'TRIGGER', 'PLAYER_CLIP']),
  /** Damage hitboxes (head/body/legs) — only bullets and explosions hit them. */
  hitbox: interactionGroups(['HITBOX'], ['PROJECTILE']),
  /** Grenades and other thrown objects: bounce off the world only. */
  projectile: interactionGroups(['PROJECTILE'], ['WORLD']),
  /** Sensors such as bomb sites and buy zones. */
  trigger: interactionGroups(['TRIGGER'], ['PLAYER']),
  /** Player clip: stops movement capsules, invisible to bullets, grenades and world queries. */
  playerClip: interactionGroups(['PLAYER_CLIP'], ['PLAYER']),
  /** Cosmetic physics (shell casings, debris). */
  debris: interactionGroups(['DEBRIS'], ['WORLD', 'DEBRIS']),
  /** Query preset: bullet ray — hits world and hitboxes, not movement capsules. */
  bulletQuery: interactionGroups(['PROJECTILE'], ['WORLD', 'HITBOX']),
  /** Query preset: static world only (ground probe, line of sight, explosion occlusion). */
  worldQuery: interactionGroups(['PLAYER'], ['WORLD']),
} as const;

/** True if two interaction groups would interact (Rapier's rule). */
export const groupsInteract = (a: number, b: number): boolean => {
  const aMembers = a >>> 16;
  const aFilter = a & 0xffff;
  const bMembers = b >>> 16;
  const bFilter = b & 0xffff;
  return (aMembers & bFilter) !== 0 && (bMembers & aFilter) !== 0;
};

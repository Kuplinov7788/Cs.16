import type { MapDefinition, SpawnPoint, Team } from '@tactical/shared';

/** Spawn points of a side, in map order: its own ones and those without a side (D-038). */
export const spawnsFor = (map: MapDefinition, team: Team): readonly SpawnPoint[] =>
  map.spawns.filter((spawn) => (spawn.team ?? team) === team);

/**
 * Whether rounds can be played on the map. Until the bots (Phase 5) the opponents are the map's training targets
 * (D-034), so a map without them is for free practice only.
 */
export const supportsRounds = (map: MapDefinition): boolean => (map.targets?.length ?? 0) > 0;

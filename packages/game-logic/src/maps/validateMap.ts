import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_MAP_RULES,
  DEFAULT_PHYSICS_CONFIG,
  TEAMS,
  isFiniteVec3,
  type BuyZone,
  type CombatConfig,
  type MapBox,
  type MapDefinition,
  type MapRulesConfig,
  type PhysicsConfig,
  type Vec3,
} from '@tactical/shared';
import { spawnsFor } from './queries.ts';

/** What a map is checked against; every field defaults to the game's configuration. */
export interface MapValidationContext {
  readonly combat: CombatConfig;
  readonly physics: PhysicsConfig;
  readonly rules: MapRulesConfig;
}

interface Box {
  readonly center: Vec3;
  readonly size: Vec3;
}

const AXES = ['x', 'y', 'z'] as const;
const FLOOR_AXES = ['x', 'z'] as const;

const isValidBox = (box: Box): boolean =>
  isFiniteVec3(box.center) && isFiniteVec3(box.size) && box.size.x > 0 && box.size.y > 0 && box.size.z > 0;

/** The point is inside the box or on a face (the same test as `bombsiteAt` and `buyZoneAt`). */
const containsPoint = (box: Box, p: Vec3): boolean => AXES.every((a) => Math.abs(p[a] - box.center[a]) <= box.size[a] / 2);

/** The boxes share some volume; touching faces do not count. */
const boxesOverlap = (a: Box, b: Box): boolean =>
  AXES.every((axis) => Math.abs(a.center[axis] - b.center[axis]) < (a.size[axis] + b.size[axis]) / 2);

/** Seen from above, the boxes share some area. */
const footprintsOverlap = (a: Box, b: Box): boolean =>
  FLOOR_AXES.every((axis) => Math.abs(a.center[axis] - b.center[axis]) < (a.size[axis] + b.size[axis]) / 2);

const topOf = (box: Box): number => box.center.y + box.size.y / 2;

/** Collidable and not rotated: the solids the box checks below understand. */
const isPlainSolid = (solid: MapBox): boolean => !solid.rotation && solid.collision !== false && isValidBox(solid);

/**
 * How high a solid's top edge stands above the floor next to it (BR-026): its top minus the highest top under its
 * footprint that is lower than its own (by more than `tolerance`). A box sunk into the floor, a box on a box and a
 * slab hovering over the floor are all measured from that floor; a taller box it leans on is not a floor. Null when
 * there is nothing under it.
 */
const ledgeHeight = (solid: MapBox, solids: readonly MapBox[], tolerance: number): number | null => {
  const top = topOf(solid);
  let floor: number | null = null;
  for (const other of solids) {
    if (other === solid || !footprintsOverlap(solid, other)) continue;
    const otherTop = topOf(other);
    if (otherTop < top - tolerance && (floor === null || otherTop > floor)) floor = otherTop;
  }
  return floor === null ? null : top - floor;
};

/**
 * Returns a list of human-readable problems (empty = valid). Cheap; run in tests for every map (D-011, D-038).
 * A map with bombsites is a rounds map: every spawn belongs to a side, each side has spawns and a buy zone, and a
 * side's spawns stand inside its own zone.
 */
export const validateMapDefinition = (map: MapDefinition, context: Partial<MapValidationContext> = {}): string[] => {
  const combat = context.combat ?? DEFAULT_COMBAT_CONFIG;
  const character = (context.physics ?? DEFAULT_PHYSICS_CONFIG).character;
  const rules = context.rules ?? DEFAULT_MAP_RULES;
  const sites = map.bombsites ?? [];
  const buyZones = map.buyZones ?? [];
  const roundsMap = sites.length > 0;
  const problems: string[] = [];
  const ids = new Set<string>();
  if (map.spawns.length === 0) problems.push('map has no spawn points');
  for (const solid of map.solids) {
    if (ids.has(solid.id)) problems.push(`duplicate solid id "${solid.id}"`);
    ids.add(solid.id);
    if (!isFiniteVec3(solid.center)) problems.push(`solid "${solid.id}" has a non-finite center`);
    if (!isFiniteVec3(solid.size) || solid.size.x <= 0 || solid.size.y <= 0 || solid.size.z <= 0) {
      problems.push(`solid "${solid.id}" must have a positive finite size`);
    }
    if (solid.rotation && !isFiniteVec3(solid.rotation)) problems.push(`solid "${solid.id}" has a non-finite rotation`);
    if (solid.collision === false && solid.visible === false) {
      problems.push(`solid "${solid.id}" is neither visible nor collidable`);
    }
  }
  map.spawns.forEach((spawn, index) => {
    if (!isFiniteVec3(spawn.position) || !Number.isFinite(spawn.yaw)) {
      problems.push(`spawn #${index} is not finite`);
      return;
    }
    if (spawn.team !== undefined && !TEAMS.includes(spawn.team)) problems.push(`spawn #${index} has an unknown team`);
    if (spawn.team === undefined && roundsMap) problems.push(`spawn #${index} has no team (a map with bombsites needs one)`);
    if (spawn.position.y <= map.killY) problems.push(`spawn #${index} is below killY`);
    // A spawn must not start inside an (unrotated) solid; the point is lifted slightly above the feet.
    const p = { x: spawn.position.x, y: spawn.position.y + 0.1, z: spawn.position.z };
    for (const solid of map.solids) {
      if (solid.rotation || solid.collision === false) continue;
      const inside =
        Math.abs(p.x - solid.center.x) < solid.size.x / 2 &&
        Math.abs(p.y - solid.center.y) < solid.size.y / 2 &&
        Math.abs(p.z - solid.center.z) < solid.size.z / 2;
      if (inside) problems.push(`spawn #${index} is inside solid "${solid.id}"`);
    }
    const site = sites.find((s) => isValidBox(s) && containsPoint(s, spawn.position));
    if (site) problems.push(`spawn #${index} is on bombsite "${site.id}"`);
    const ownZones = buyZones.filter((zone) => zone.team === spawn.team);
    if (ownZones.length > 0 && !ownZones.some((zone) => containsPoint(zone, spawn.position))) {
      problems.push(`spawn #${index} is outside the ${spawn.team ?? ''} buy zone`);
    }
  });
  map.spawns.forEach((a, i) => {
    map.spawns.slice(i + 1).forEach((b, k) => {
      if (!isFiniteVec3(a.position) || !isFiniteVec3(b.position)) return;
      const distance = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y, a.position.z - b.position.z);
      if (distance < rules.minSpawnSpacing) problems.push(`spawns #${i} and #${i + 1 + k} are closer than ${rules.minSpawnSpacing} m`);
    });
  });
  if (roundsMap) {
    for (const team of TEAMS) {
      if (spawnsFor(map, team).length === 0) problems.push(`no spawn point for the ${team} side`);
      if (!buyZones.some((zone) => zone.team === team)) problems.push(`no buy zone for the ${team} side`);
    }
  }
  const targetIds = new Set<string>();
  for (const target of map.targets ?? []) {
    if (targetIds.has(target.id)) problems.push(`duplicate target id "${target.id}"`);
    targetIds.add(target.id);
    if (!isFiniteVec3(target.position) || !Number.isFinite(target.yaw)) {
      problems.push(`target "${target.id}" is not finite`);
      continue;
    }
    if (target.position.y <= map.killY) problems.push(`target "${target.id}" is below killY`);
    const armor = target.armor ?? 0;
    if (!Number.isInteger(armor) || armor < 0 || armor > combat.maxArmor) {
      problems.push(`target "${target.id}" armor must be an integer in 0…${combat.maxArmor}`);
    }
    if (target.helmet && armor === 0) problems.push(`target "${target.id}" has a helmet without armor`);
    const p = { x: target.position.x, y: target.position.y + 0.1, z: target.position.z };
    for (const solid of map.solids) {
      if (solid.rotation || solid.collision === false) continue;
      const inside =
        Math.abs(p.x - solid.center.x) < solid.size.x / 2 &&
        Math.abs(p.y - solid.center.y) < solid.size.y / 2 &&
        Math.abs(p.z - solid.center.z) < solid.size.z / 2;
      if (inside) problems.push(`target "${target.id}" is inside solid "${solid.id}"`);
    }
  }
  const siteIds = new Set<string>();
  const checkedSites: Box[] = [];
  for (const site of sites) {
    const idOk = site.id !== '' && !siteIds.has(site.id);
    if (!idOk) problems.push(`bombsite id "${site.id}" is empty or duplicate`);
    siteIds.add(site.id);
    if (!isValidBox(site)) {
      problems.push(`bombsite "${site.id}" must have a finite center and a positive size`);
      continue;
    }
    if (site.center.y + site.size.y / 2 <= map.killY) problems.push(`bombsite "${site.id}" is below killY`);
    if (!idOk) continue;
    const other = sites.find((s) => checkedSites.includes(s) && boxesOverlap(s, site));
    if (other) problems.push(`bombsites "${other.id}" and "${site.id}" overlap`);
    checkedSites.push(site);
  }
  const checkedZones: { readonly index: number; readonly zone: BuyZone }[] = [];
  buyZones.forEach((zone, index) => {
    const teamOk = TEAMS.includes(zone.team);
    if (!teamOk) problems.push(`buy zone #${index} has an unknown team`);
    if (!isValidBox(zone)) {
      problems.push(`buy zone #${index} must have a finite center and a positive size`);
      return;
    }
    if (!teamOk) return;
    const other = checkedZones.find((c) => c.zone.team !== zone.team && boxesOverlap(c.zone, zone));
    if (other) problems.push(`buy zones #${other.index} (${other.zone.team}) and #${index} (${zone.team}) overlap`);
    checkedZones.push({ index, zone });
  });
  const plain = map.solids.filter(isPlainSolid);
  for (const solid of plain) {
    const height = ledgeHeight(solid, plain, rules.contactTolerance);
    if (height !== null && height > character.autostepMaxHeight && height < rules.minObstacleHeight) {
      problems.push(
        `solid "${solid.id}" is a ${height.toFixed(2)} m ledge: a step is at most ${character.autostepMaxHeight} m, ` +
          `an obstacle at least ${rules.minObstacleHeight} m (BR-026)`,
      );
    }
  }
  return problems;
};

import { DEFAULT_COMBAT_CONFIG, TEAMS, isFiniteVec3, type CombatConfig, type MapDefinition } from '@tactical/shared';

/** Returns a list of human-readable problems (empty = valid). Cheap; run in tests for every map. */
export const validateMapDefinition = (map: MapDefinition, combat: CombatConfig = DEFAULT_COMBAT_CONFIG): string[] => {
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
  });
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
  for (const site of map.bombsites ?? []) {
    if (site.id === '' || siteIds.has(site.id)) problems.push(`bombsite id "${site.id}" is empty or duplicate`);
    siteIds.add(site.id);
    if (!isFiniteVec3(site.center) || !isFiniteVec3(site.size) || site.size.x <= 0 || site.size.y <= 0 || site.size.z <= 0) {
      problems.push(`bombsite "${site.id}" must have a finite center and a positive size`);
      continue;
    }
    if (site.center.y + site.size.y / 2 <= map.killY) problems.push(`bombsite "${site.id}" is below killY`);
  }
  (map.buyZones ?? []).forEach((zone, index) => {
    if (!TEAMS.includes(zone.team)) problems.push(`buy zone #${index} has an unknown team`);
    if (!isFiniteVec3(zone.center) || !isFiniteVec3(zone.size) || zone.size.x <= 0 || zone.size.y <= 0 || zone.size.z <= 0) {
      problems.push(`buy zone #${index} must have a finite center and a positive size`);
    }
  });
  return problems;
};

import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_RULES, DEFAULT_MOVEMENT_CONFIG, DEFAULT_PHYSICS_CONFIG, type MapBox, type MapDefinition, type Vec3 } from '@tactical/shared';
import {
  DEFAULT_MAP_ID,
  MAPS,
  MAP_IDS,
  SAROB_LANDMARKS as S,
  SOHIL_LANDMARKS as K,
  TRAINING_GROUND_LANDMARKS as L,
  getMapDefinition,
  isMapId,
  spawnsFor,
  supportsRounds,
  validateMapDefinition,
} from '../src/index.ts';
import { buildFloorGrid, cellOf, distanceToArea, isFree, walkDistances } from './floorGrid.ts';

describe('maps', () => {
  it('every registered map is valid', () => {
    for (const map of Object.values(MAPS)) {
      expect(validateMapDefinition(map)).toEqual([]);
    }
  });

  it('validator catches broken data', () => {
    const broken = {
      ...getMapDefinition('training'),
      spawns: [{ position: { x: 0, y: -0.2, z: 0 }, yaw: 0 }],
      solids: [
        { id: 'a', center: { x: 0, y: -0.5, z: 0 }, size: { x: 10, y: 1, z: 10 }, surface: 'sand', look: 'sand' },
        { id: 'a', center: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 1, z: 1 }, surface: 'sand', look: 'sand' },
      ],
    } as const;
    const problems = validateMapDefinition(broken);
    expect(problems.some((p) => p.includes('duplicate'))).toBe(true);
    expect(problems.some((p) => p.includes('positive'))).toBe(true);
    expect(problems.some((p) => p.includes('inside solid'))).toBe(true);
  });

  it('isMapId only accepts registered ids', () => {
    expect(isMapId('training')).toBe(true);
    expect(isMapId('__proto__')).toBe(false);
    expect(isMapId('unknown')).toBe(false);
  });
});

describe('bombsites (D-035)', () => {
  it('the training map has site A on open ground and site B on top of the ramp platform', () => {
    const map = getMapDefinition('training');
    expect(map.bombsites?.map((s) => s.id)).toEqual(['A', 'B']);
    const b = map.bombsites![1]!;
    const platform = map.solids.find((s) => s.id === 'platform-east')!;
    const platformTop = platform.center.y + platform.size.y / 2;
    expect(platformTop).toBe(L.bombsiteB.y);
    // Feet on the platform are inside B, feet on the sand beside it are not.
    expect(b.center.y - b.size.y / 2).toBeLessThan(platformTop);
    expect(b.center.y + b.size.y / 2).toBeGreaterThan(platformTop);
    expect(b.center.y - b.size.y / 2).toBeGreaterThan(0);
    for (const a of ['x', 'z'] as const) {
      expect(Math.abs(b.center[a] - platform.center[a]) + b.size[a] / 2).toBeLessThanOrEqual(platform.size[a] / 2);
    }
    const site = map.bombsites![0]!;
    // Feet standing on the floor are inside; nothing solid stands in the box.
    expect(site.center.y - site.size.y / 2).toBeLessThan(0);
    expect(site.center.y + site.size.y / 2).toBeGreaterThan(0);
    for (const solid of map.solids) {
      if (solid.id === 'ground' || solid.collision === false) continue;
      const overlaps = (['x', 'y', 'z'] as const).every(
        (a) => Math.abs(solid.center[a] - site.center[a]) < (solid.size[a] + site.size[a]) / 2,
      );
      expect(overlaps, solid.id).toBe(false);
    }
  });

  it('validator rejects duplicate, empty, flat and lost bombsites', () => {
    const map = getMapDefinition('training');
    const box = { center: { x: 0, y: 1, z: 0 }, size: { x: 4, y: 3, z: 4 } };
    const problems = validateMapDefinition({
      ...map,
      bombsites: [
        { id: 'A', ...box },
        { id: 'A', ...box },
        { id: '', ...box },
        { id: 'flat', center: box.center, size: { x: 4, y: 0, z: 4 } },
        { id: 'lost', center: { x: 0, y: -40, z: 0 }, size: box.size },
      ],
    });
    expect(problems).toEqual([
      'bombsite id "A" is empty or duplicate',
      'bombsite id "" is empty or duplicate',
      'bombsite "flat" must have a finite center and a positive size',
      'bombsite "lost" is below killY',
    ]);
  });
});

describe('training map stairs', () => {
  it('uses visual steps with an invisible clip ramp', () => {
    const map = getMapDefinition('training');
    const clip = map.solids.find((s) => s.id === 'stairs-clip');
    expect(clip?.visible).toBe(false);
    const steps = map.solids.filter((s) => s.id.startsWith('stair-'));
    expect(steps).toHaveLength(6);
    expect(steps.filter((s) => s.collision !== false)).toHaveLength(1); // only the top step collides
  });

  it('rejects a solid that is neither visible nor collidable', () => {
    const map = getMapDefinition('training');
    const ghost = { ...map.solids[0]!, id: 'ghost', collision: false, visible: false };
    expect(validateMapDefinition({ ...map, solids: [...map.solids, ghost] }).some((p) => p.includes('ghost'))).toBe(true);
  });

  it('validates training targets (duplicates, inside solids, below killY)', () => {
    const map = getMapDefinition('training');
    expect(map.targets?.length).toBe(3);
    const broken = {
      ...map,
      targets: [
        { id: 't', position: { x: 0, y: 0, z: 0 }, yaw: 0 },
        { id: 't', position: { x: 0, y: -50, z: 0 }, yaw: 0 },
        { id: 'in-pillar', position: { x: 8, y: 0, z: 4 }, yaw: 0 },
      ],
    };
    const problems = validateMapDefinition(broken);
    expect(problems.some((p) => p.includes('duplicate target'))).toBe(true);
    expect(problems.some((p) => p.includes('below killY'))).toBe(true);
    expect(problems.some((p) => p.includes('inside solid "pillar"'))).toBe(true);
  });

  it('validates target protection: armor 0…max, helmet only with armor', () => {
    const map = getMapDefinition('training');
    const at = { position: { x: 0, y: 0, z: -18 }, yaw: 0 };
    const broken = {
      ...map,
      targets: [
        { id: 'over', ...at, armor: 101 },
        { id: 'fraction', ...at, armor: 12.5 },
        { id: 'bare-helmet', ...at, helmet: true },
        { id: 'ok', ...at, armor: 50, helmet: true },
      ],
    };
    expect(validateMapDefinition(broken)).toEqual([
      'target "over" armor must be an integer in 0…100',
      'target "fraction" armor must be an integer in 0…100',
      'target "bare-helmet" has a helmet without armor',
    ]);
  });
});

describe('map registry and sides (D-038)', () => {
  it('every map id is listed, the default one first; a map plays rounds when it has targets', () => {
    expect(MAP_IDS).toEqual(Object.keys(MAPS));
    expect(MAP_IDS).toContain(DEFAULT_MAP_ID);
    expect(supportsRounds(getMapDefinition('training'))).toBe(true);
    expect(supportsRounds({ ...getMapDefinition('training'), targets: [] })).toBe(false);
  });

  it('spawnsFor gives a side its own spawns in map order, plus the ones without a side', () => {
    const map = getMapDefinition('training');
    expect(spawnsFor(map, 'attack').map((s) => s.position.z)).toEqual([18, 18]);
    expect(spawnsFor(map, 'defense').map((s) => s.position)).toEqual([L.defenseSpawn, { ...L.defenseSpawn, x: L.defenseSpawn.x + 3 }]);
    const shared = { position: { x: 0, y: 0, z: 0 }, yaw: 0 };
    const practice: MapDefinition = { ...map, spawns: [shared, map.spawns[2]!] };
    expect(spawnsFor(practice, 'attack')).toEqual([shared]);
    expect(spawnsFor(practice, 'defense')).toEqual([shared, map.spawns[2]]);
  });

  it('the attackers face the targets, the defenders face the attackers', () => {
    for (const spawn of getMapDefinition('training').spawns) expect(spawn.yaw).toBe(spawn.team === 'attack' ? 0 : Math.PI);
  });
});

describe('rounds map rules (D-038)', () => {
  const map = getMapDefinition('training');
  const [a0, a1, d0, d1] = map.spawns as [MapDefinition['spawns'][0], MapDefinition['spawns'][0], MapDefinition['spawns'][0], MapDefinition['spawns'][0]];

  it('a map with bombsites gives every spawn a side, and each side spawns and a buy zone', () => {
    const untagged = { position: a0.position, yaw: 0 };
    // A spawn without a side still counts for both (spawnsFor), so only the missing side is reported.
    expect(validateMapDefinition({ ...map, spawns: [untagged, a1] })).toEqual(['spawn #0 has no team (a map with bombsites needs one)']);
    expect(validateMapDefinition({ ...map, spawns: [a0, a1] })).toEqual(['no spawn point for the defense side']);
    expect(validateMapDefinition({ ...map, spawns: [a0, { ...d0, team: 'neither' as never }] })).toEqual([
      'spawn #1 has an unknown team',
      'no spawn point for the defense side',
    ]);
    expect(validateMapDefinition({ ...map, buyZones: map.buyZones!.slice(0, 1) })).toEqual(['no buy zone for the defense side']);
    // Without bombsites (free practice) a spawn needs no side.
    expect(validateMapDefinition({ ...map, bombsites: [], spawns: [untagged], buyZones: [] })).toEqual([]);
  });

  it('a spawn stands inside its own side\'s buy zone, never on a bombsite', () => {
    const outside = { ...d1, position: { x: 0, y: 0, z: 0 } };
    expect(validateMapDefinition({ ...map, spawns: [a0, a1, d0, outside] })).toEqual(['spawn #3 is outside the defense buy zone']);
    const onSite = { ...d1, position: L.bombsiteA };
    expect(validateMapDefinition({ ...map, spawns: [a0, a1, d0, onSite] })).toEqual([
      'spawn #3 is on bombsite "A"',
      'spawn #3 is outside the defense buy zone',
    ]);
  });

  it('spawns keep their distance; bombsites and the two sides\' buy zones do not overlap', () => {
    const close = { ...a1, position: { ...a0.position, x: a0.position.x + DEFAULT_MAP_RULES.minSpawnSpacing - 0.01 } };
    expect(validateMapDefinition({ ...map, spawns: [a0, close, d0, d1] })).toEqual([
      `spawns #0 and #1 are closer than ${DEFAULT_MAP_RULES.minSpawnSpacing} m`,
    ]);
    const [siteA, siteB] = map.bombsites!;
    expect(validateMapDefinition({ ...map, bombsites: [siteA!, { ...siteB!, center: { ...siteA!.center, x: siteA!.center.x + 1 } }] })).toEqual([
      'bombsites "A" and "B" overlap',
    ]);
    const [attackZone, defenseZone] = map.buyZones!;
    const reaching = { ...defenseZone!, size: { ...defenseZone!.size, z: 80 } }; // reaches the attackers' zone in the south
    expect(validateMapDefinition({ ...map, buyZones: [attackZone!, reaching] })).toEqual([
      'buy zones #0 (attack) and #1 (defense) overlap',
    ]);
    // Two zones of the same side may overlap.
    expect(validateMapDefinition({ ...map, buyZones: [...map.buyZones!, { ...attackZone!, center: { ...attackZone!.center, x: 4 } }] })).toEqual([]);
  });
});

describe('ledges (BR-026, D-038)', () => {
  const step = DEFAULT_PHYSICS_CONFIG.character.autostepMaxHeight;
  const obstacle = DEFAULT_MAP_RULES.minObstacleHeight;
  const map = getMapDefinition('training');
  const crate = (id: string, height: number, y = height / 2, x = 6): MapBox => ({
    id,
    center: { x, y, z: 12 },
    size: { x: 1, y: height, z: 1 },
    surface: 'wood',
    look: 'woodCrate',
  });
  const problemsWith = (...solids: MapBox[]) => validateMapDefinition({ ...map, solids: [...map.solids, ...solids] });

  it('a box between a step and an obstacle is reported; a step and an obstacle are not', () => {
    expect(problemsWith(crate('step', step), crate('obstacle', obstacle, obstacle / 2, 8))).toEqual([]);
    expect(problemsWith(crate('awkward', 0.45))).toEqual([
      `solid "awkward" is a 0.45 m ledge: a step is at most ${step} m, an obstacle at least ${obstacle} m (BR-026)`,
    ]);
  });

  it('measures from the floor under the box: a box on a box, a box sunk into the floor, a low hovering slab', () => {
    const ledges = (...solids: MapBox[]) => problemsWith(...solids).map((p) => p.slice(0, p.indexOf(' ledge') + 6));
    // 1 m crate with a 0.45 m box on top: the ledge from the crate's top is 0.45 m.
    expect(ledges(crate('base', 1), crate('on-top', 0.45, 1 + 0.45 / 2))).toEqual(['solid "on-top" is a 0.45 m ledge']);
    // 0.6 m box sunk 0.15 m into the sand shows 0.45 m.
    expect(ledges(crate('sunk', 0.6, 0.3 - 0.15))).toEqual(['solid "sunk" is a 0.45 m ledge']);
    // A slab hovering 0.3 m over the sand still has its top edge 0.45 m above it.
    expect(ledges(crate('shelf', 0.15, 0.375))).toEqual(['solid "shelf" is a 0.45 m ledge']);
    // A taller box it leans against is not its floor: a 0.45 m kerb half into a 2 m block is still a ledge.
    expect(ledges(crate('block', 2, 1, 6), crate('kerb', 0.45, 0.225, 6.6))).toEqual(['solid "kerb" is a 0.45 m ledge']);
    // Two boxes almost flush (2 cm apart, within contactTolerance) are one surface: both edges stand on the sand.
    expect(ledges(crate('left', 0.45), crate('right', 0.43, 0.215, 6.6))).toEqual([
      'solid "left" is a 0.45 m ledge',
      'solid "right" is a 0.43 m ledge',
    ]);
    // A beam high up is far above any floor; a box with nothing under it (outside the ground) is left alone.
    expect(problemsWith(crate('beam', 0.45, 3), crate('outside', 0.45, 0.225, 40))).toEqual([]);
  });

  it('only collidable, unrotated boxes count (clip ramps and visual steps are checked by their own tests)', () => {
    expect(problemsWith({ ...crate('visual', 0.45), collision: false })).toEqual([]);
    expect(problemsWith({ ...crate('tilted', 0.45), rotation: { x: 0.1, y: 0, z: 0 } })).toEqual([]);
  });
});

describe('Sarob — Map 1 (TASK 014, D-039)', () => {
  const map = getMapDefinition('sarob');
  const grid = buildFloorGrid(map);
  const sites = map.bombsites ?? [];
  const site = (id: string) => sites.find((s) => s.id === id)!;
  const reach = (from: Vec3) => {
    const dist = walkDistances(grid, from);
    return { dist, toSite: (id: string) => distanceToArea(grid, dist, site(id)) };
  };

  it('is a rounds map listed after Training Yard: sites A and B, five spawns and a buy zone per side, five targets', () => {
    expect(MAP_IDS.indexOf('sarob')).toBe(1);
    expect(supportsRounds(map)).toBe(true);
    expect(sites.map((s) => s.id)).toEqual(['A', 'B']);
    expect(spawnsFor(map, 'attack')).toHaveLength(5);
    expect(spawnsFor(map, 'defense')).toHaveLength(5);
    expect(map.buyZones?.map((z) => z.team)).toEqual(['attack', 'defense']);
    expect(map.targets).toHaveLength(5);
    expect(validateMapDefinition(map)).toEqual([]);
  });

  it('every spawn of both sides walks to both sites on the ground', () => {
    for (const spawn of map.spawns) {
      expect(isFree(grid, spawn.position), JSON.stringify(spawn.position)).toBe(true);
      const r = reach(spawn.position);
      for (const s of sites) expect(r.toSite(s.id), `${spawn.team} ${JSON.stringify(spawn.position)} → ${s.id}`).toBeLessThan(Infinity);
    }
  });

  it('the defenders reach each site well before the attackers (genre balance: at most 3/4 of the way)', () => {
    const attack = reach(S.attackSpawn);
    const defense = reach(S.defenseSpawn);
    for (const id of ['A', 'B']) {
      const t = attack.toSite(id);
      const d = defense.toSite(id);
      expect(d, `${id}: defenders ${d.toFixed(1)} m, attackers ${t.toFixed(1)} m`).toBeLessThan(0.75 * t);
      // A real walk, not across the map in a straight line: the town has streets, not open sand.
      expect(t).toBeGreaterThan(50);
    }
  });

  it('the long west street is one open lane of more than 40 m; the waypoints of both routes are on the floor', () => {
    const [streetSouth, streetNorth] = S.longStreetRoute;
    for (let z = streetSouth!.z; z >= streetNorth!.z; z -= grid.cell) expect(isFree(grid, { x: streetSouth!.x, z }), `z ${z}`).toBe(true);
    expect(streetSouth!.z - streetNorth!.z).toBeGreaterThan(40);
    for (const wp of [...S.longStreetRoute, ...S.marketRoute, S.siteA, S.siteB, S.towerStairsBottom]) expect(isFree(grid, wp), JSON.stringify(wp)).toBe(true);
  });

  it('the attackers can walk up to every target on the ground (the tower one by the stairs — runtime test)', () => {
    const attack = reach(S.attackSpawn);
    const ground = (map.targets ?? []).filter((t) => t.position.y === 0);
    expect(ground.map((t) => t.id)).toEqual(['sarob-a-site', 'sarob-mid', 'sarob-b-site', 'sarob-b-arcade']);
    for (const t of ground) expect(attack.dist[cellOf(grid, t.position)], t.id).toBeLessThan(Infinity);
    const tower = map.solids.find((s) => s.id === 'tower')!;
    const onTower = map.targets!.find((t) => t.id === 'sarob-a-tower')!;
    expect(onTower.position.y).toBe(tower.center.y + tower.size.y / 2);
    expect(S.towerTop.y).toBe(onTower.position.y);
  });

  it('no roof is within jumping reach: whatever stands next to a building is lower by more than a jump', () => {
    const jump = DEFAULT_MOVEMENT_CONFIG.jumpHeight;
    const isBuilding = (s: MapBox) => /^(town-wall|fortress|house|adobe-house|shop)-/.test(s.id);
    const buildings = map.solids.filter(isBuilding);
    const props = map.solids.filter((s) => !isBuilding(s) && s.id !== 'ground' && s.collision !== false && s.visible !== false);
    const near = (a: MapBox, b: MapBox, gap: number) =>
      (['x', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) <= (a.size[axis] + b.size[axis]) / 2 + gap);
    expect(buildings.length).toBeGreaterThan(10);
    for (const b of buildings) {
      const roof = b.center.y + b.size.y / 2;
      expect(roof, b.id).toBeGreaterThan(DEFAULT_MAP_RULES.minObstacleHeight + jump * 2);
      for (const p of props.filter((p) => near(p, b, 1))) {
        expect(roof - (p.center.y + p.size.y / 2), `${p.id} by ${b.id}`).toBeGreaterThan(jump + 0.3);
      }
    }
  });
});

describe('Sohil — Map 2 (TASK 015)', () => {
  const map = getMapDefinition('sohil');
  const grid = buildFloorGrid(map);
  const sites = map.bombsites ?? [];
  const site = (id: string) => sites.find((s) => s.id === id)!;
  const reach = (from: Vec3) => {
    const dist = walkDistances(grid, from);
    return { dist, toSite: (id: string) => distanceToArea(grid, dist, site(id)) };
  };
  const isBuilding = (s: MapBox) => /^(cliff|house|low-house|warehouse)-/.test(s.id);

  it('is a rounds map listed after Sarob: sites A and B, five spawns and a buy zone per side, five targets', () => {
    expect(MAP_IDS).toEqual(['training', 'sarob', 'sohil']);
    expect(supportsRounds(map)).toBe(true);
    expect(sites.map((s) => s.id)).toEqual(['A', 'B']);
    expect(spawnsFor(map, 'attack')).toHaveLength(5);
    expect(spawnsFor(map, 'defense')).toHaveLength(5);
    expect(map.buyZones?.map((z) => z.team)).toEqual(['attack', 'defense']);
    expect(map.targets).toHaveLength(5);
    expect(validateMapDefinition(map)).toEqual([]);
  });

  it('every spawn of both sides walks to both sites on the ground', () => {
    for (const spawn of map.spawns) {
      expect(isFree(grid, spawn.position), JSON.stringify(spawn.position)).toBe(true);
      const r = reach(spawn.position);
      for (const s of sites) expect(r.toSite(s.id), `${spawn.team} ${JSON.stringify(spawn.position)} → ${s.id}`).toBeLessThan(Infinity);
    }
  });

  it('the defenders reach each site well before the attackers (at most 3/4 of the way), the attackers walk over 50 m', () => {
    const attack = reach(K.attackSpawn);
    const defense = reach(K.defenseSpawn);
    for (const id of ['A', 'B']) {
      const t = attack.toSite(id);
      const d = defense.toSite(id);
      expect(d, `${id}: defenders ${d.toFixed(1)} m, attackers ${t.toFixed(1)} m`).toBeLessThan(0.75 * t);
      expect(t).toBeGreaterThan(50);
    }
  });

  it('the quay road is one open lane of more than 40 m to the harbour; the waypoints of both routes are on the floor', () => {
    const [, laneSouth, laneNorth] = K.quayRoute;
    for (let z = laneSouth!.z; z >= laneNorth!.z; z -= grid.cell) expect(isFree(grid, { x: laneSouth!.x, z }), `z ${z}`).toBe(true);
    expect(laneSouth!.z - laneNorth!.z).toBeGreaterThan(40);
    for (const wp of [...K.quayRoute, ...K.midRoute, ...K.midToARoute, K.siteA, K.siteB, K.plaza, K.deckStairsBottom]) expect(isFree(grid, wp), JSON.stringify(wp)).toBe(true);
  });

  it('the streets are narrow: every plan street is one 4 m cell wide (a lane, not a square)', () => {
    // Mid street, west street and the quay road: walls on both sides, 4 m apart.
    for (const [x, z] of [[2, 14], [-30, 8], [30, 6]] as const) {
      expect(isFree(grid, { x, z }), `${x},${z}`).toBe(true);
      expect(isFree(grid, { x: x - 2.1, z }), `${x - 2.1},${z}`).toBe(false);
      expect(isFree(grid, { x: x + 2.1, z }), `${x + 2.1},${z}`).toBe(false);
    }
  });

  it('the attackers can walk up to every target on the ground (the deck one by the stairs — runtime test)', () => {
    const attack = reach(K.attackSpawn);
    const ground = (map.targets ?? []).filter((t) => t.position.y === 0);
    expect(ground.map((t) => t.id)).toEqual(['sohil-a-site', 'sohil-mid', 'sohil-b-site', 'sohil-b-yard']);
    for (const t of ground) expect(attack.dist[cellOf(grid, t.position)], t.id).toBeLessThan(Infinity);
    const deck = map.solids.find((s) => s.id === 'deck')!;
    const onDeck = map.targets!.find((t) => t.id === 'sohil-a-deck')!;
    expect(onDeck.position.y).toBe(deck.center.y + deck.size.y / 2);
    expect(K.deckTop.y).toBe(onDeck.position.y);
  });

  it('no roof is within jumping reach: whatever stands next to a building is lower by more than a jump', () => {
    const jump = DEFAULT_MOVEMENT_CONFIG.jumpHeight;
    const buildings = map.solids.filter(isBuilding);
    const props = map.solids.filter((s) => !isBuilding(s) && s.id !== 'ground' && s.collision !== false && s.visible !== false);
    const near = (a: MapBox, b: MapBox, gap: number) =>
      (['x', 'z'] as const).every((axis) => Math.abs(a.center[axis] - b.center[axis]) <= (a.size[axis] + b.size[axis]) / 2 + gap);
    expect(buildings.length).toBeGreaterThan(20);
    for (const b of buildings) {
      const roof = b.center.y + b.size.y / 2;
      expect(roof, b.id).toBeGreaterThan(DEFAULT_MAP_RULES.minObstacleHeight + jump * 2);
      for (const p of props.filter((p) => near(p, b, 1))) {
        expect(roof - (p.center.y + p.size.y / 2), `${p.id} by ${b.id}`).toBeGreaterThan(jump + 0.3);
      }
    }
  });

  it('every house wears a tiled roof of its own footprint; the cliff wall and the warehouses do not', () => {
    const houses = map.solids.filter((s) => /^(house|low-house)-\d+-\d+$/.test(s.id));
    expect(houses.length).toBeGreaterThan(10);
    for (const house of houses) {
      const roof = map.solids.find((s) => s.id === `${house.id}-roof`);
      expect(roof?.look, house.id).toBe('roofTile');
      expect(roof!.center.y - roof!.size.y / 2).toBeCloseTo(house.center.y + house.size.y / 2, 9);
      expect([roof!.center.x, roof!.center.z, roof!.size.x, roof!.size.z]).toEqual([house.center.x, house.center.z, house.size.x, house.size.z]);
    }
    expect(map.solids.filter((s) => s.look === 'roofTile')).toHaveLength(houses.length);
    expect(map.solids.some((s) => /^(cliff|warehouse)-.*-roof$/.test(s.id))).toBe(false);
  });

  it('doors and shutters are decoration hung on a house wall: no collider, back flush with the wall, within it', () => {
    const shutters = map.solids.filter((s) => s.look === 'shutter');
    expect(shutters.length).toBeGreaterThan(10);
    const walls = map.solids.filter((s) => isBuilding(s) && !s.id.endsWith('-roof'));
    for (const sh of shutters) {
      expect(sh.collision, sh.id).toBe(false);
      const thin = sh.size.x < sh.size.z ? 'x' : 'z';
      const along = thin === 'x' ? 'z' : 'x';
      const hung = walls.some((w) =>
        [-1, 1].some((side) => {
          const face = w.center[thin] + (side * w.size[thin]) / 2;
          const back = sh.center[thin] - (side * sh.size[thin]) / 2;
          return (
            Math.abs(face - back) < 1e-9 &&
            Math.abs(sh.center[along] - w.center[along]) + sh.size[along] / 2 <= w.size[along] / 2 + 4 && // may span two houses in a row
            sh.center.y + sh.size.y / 2 <= w.center.y + w.size.y / 2
          );
        }),
      );
      expect(hung, sh.id).toBe(true);
    }
  });
});

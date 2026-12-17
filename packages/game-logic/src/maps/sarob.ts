import type { MapBox, MapDefinition, SolidLook, SurfaceMaterial, Vec3 } from '@tactical/shared';
import { layoutSolids, stairsNorth, type LayoutPlan } from './build.ts';

/**
 * "Sarob" (mirage) — Map 1, an original desert town (TASK 014, D-009, D-039). 80 × 80 m inside the town wall.
 * The spawns face each other across the diagonal: the attackers in the south-west, the defenders in the north-east.
 * Site A is the fortress yard (qal'a) in the north with a tower reached by stairs; site B is the caravanserai yard in
 * the east with an arcade (ayvon). In the middle a bazaar square with a well. The attackers reach A through the long
 * west street (uzun ko'cha) or through the bazaar; B through the market street in the south or through the bazaar.
 * The defenders are about twice as close to both sites (test).
 *
 * Plan (4 m cells, north up): W town wall · Q fortress wall · H tall house · h low house · k shop · . floor.
 */
const PLAN: LayoutPlan = {
  cell: 4,
  originX: -40,
  originZ: -40,
  open: '.',
  rows: [
    //        x: −40 … +40
    'WWWWWWWWWWWWWWWWWWWW', // z −40
    'WQQQ......QQQQ.....W', //   −36  A yard · defenders' yard
    'W..Q...............W', //   −32  long street top · A yard · north street · defenders' yard
    'W..Q......HHHH.....W', //   −28
    'W.........HHHH.....W', //   −24  the long street's gate into A
    'W..HHHHH.hhhhh.kk..W', //   −20  A passage · defenders' alley · east lane
    'W..HHHHH.hhhhh.kk..W', //   −16
    'W..HHHHH.hhhhh.kk..W', //   −12
    'W..HHHHH.hhhhh.kk..W', //    −8
    'W..hhhh........kk..W', //    −4  bazaar square · defenders' alley mouth
    'W..hhhh.....kkk....W', //     0  bazaar · caravanserai yard
    'W..hhhh............W', //     4  bazaar · B passage · caravanserai
    'W..hhh......kk.....W', //     8  bazaar's west mouth
    'W..kkk.HHHHHHH.....W', //    12  attackers' alley
    'W..kkk.HHHHHHH.....W', //    16
    'W..kkk.HHHHHHHH..HHW', //    20  caravanserai gate
    'W....k.HHHHHHHH..HHW', //    24  attackers' yard
    'W................HHW', //    28  market street
    'W................HHW', //    32
    'WWWWWWWWWWWWWWWWWWWW', //    36
  ],
  blocks: {
    W: { prefix: 'town-wall', height: 8, look: 'stone', surface: 'concrete' },
    Q: { prefix: 'fortress', height: 7, look: 'stone', surface: 'concrete' },
    H: { prefix: 'house', height: 6, look: 'plaster', surface: 'concrete' },
    h: { prefix: 'adobe-house', height: 4.5, look: 'adobe', surface: 'concrete' },
    k: { prefix: 'shop', height: 3.6, look: 'adobe', surface: 'concrete' },
  },
};

/** A box standing on `y0` (default the ground). */
const box = (
  id: string,
  x: number,
  z: number,
  size: Vec3,
  look: SolidLook,
  surface: SurfaceMaterial,
  y0 = 0,
): MapBox => ({ id, center: { x, y: y0 + size.y / 2, z }, size, look, surface });

const crate = (id: string, x: number, z: number, edge = 1, y0 = 0): MapBox =>
  box(id, x, z, { x: edge, y: edge, z: edge }, 'woodCrate', 'wood', y0);

const metalCrate = (id: string, x: number, z: number, size: Vec3 = { x: 1, y: 1, z: 1 }): MapBox =>
  box(id, x, z, size, 'metalCrate', 'metal');

// A market stall against a wall: a 1 m counter and a striped awning above it, too high to climb onto (TASK 014).
const STALL_WIDTH = 3;
const COUNTER_HEIGHT = 1;
const AWNING_Y = 2.5;
const AWNING_DEPTH = 2.2;
/** `wallZ` — the wall the stall leans on; `side` — +1 if the wall is south of the stall, −1 if north. */
const stall = (id: string, x: number, wallZ: number, side: 1 | -1): MapBox[] => [
  box(`${id}-counter`, x, wallZ - side * 0.5, { x: STALL_WIDTH, y: COUNTER_HEIGHT, z: 1 }, 'woodCrate', 'wood'),
  box(`${id}-awning`, x, wallZ - side * (AWNING_DEPTH / 2), { x: STALL_WIDTH + 0.4, y: 0.1, z: AWNING_DEPTH }, 'cloth', 'wood', AWNING_Y),
];

// Site A's tower: a 2 m stone platform in the yard's north-west corner, stairs climbing north along the fortress wall.
const TOWER = { x: -21, z: -33, size: 6, height: 2 } as const;
const TOWER_STAIRS_FRONT_Z = -27; // the lowest step's front edge; the top step meets the platform at z = −30
const TOWER_STAIRS_X = -22.5;

// The caravanserai's arcade (ayvon) along B's east wall: pillars and a flat roof.
const ARCADE_X = 33.3;
const ARCADE_PILLAR_HEIGHT = 3.2;
const ARCADE_PILLAR_ZS = [1.5, 6, 10.5, 15, 19.5] as const;

const details: MapBox[] = [
  // Attackers' yard
  crate('t-crate-1', -22.4, 34.4, 1.2),
  metalCrate('t-crate-2', -34.5, 34.5),

  // The long west street: cover along the walls
  crate('long-crate-1', -34.9, 10, 1.2),
  crate('long-crate-2', -34.8, 8.6),
  crate('long-crate-3', -29.1, -8),
  crate('long-crate-4', -34.9, -18, 1.2),

  // Fortress yard (site A)
  box('tower', TOWER.x, TOWER.z, { x: TOWER.size, y: TOWER.height, z: TOWER.size }, 'stone', 'concrete'),
  ...stairsNorth({
    id: 'tower-stairs',
    x: TOWER_STAIRS_X,
    zFront: TOWER_STAIRS_FRONT_Z,
    width: 3,
    rise: TOWER.height,
    steps: 6,
    tread: 0.5,
    look: 'stone',
    surface: 'concrete',
  }),
  crate('a-crate-1', -9, -25.5, 1.2),
  crate('a-crate-2', -7.8, -25.5, 1.2),
  crate('a-crate-3', -8.4, -25.5, 1.2, 1.2),
  box('a-wall', -3.5, -33, { x: 5, y: 1.1, z: 0.5 }, 'stone', 'concrete'),
  metalCrate('a-crate-metal', -15, -22.5),

  // North street and the defenders' yard
  crate('north-crate-1', 2, -31),
  crate('north-crate-2', 3.05, -31),
  metalCrate('d-tank', 34, -34, { x: 2, y: 2, z: 2 }),
  crate('d-crate', 23, -21.5),
  crate('lane-crate', 34.9, -10),
  crate('alley-crate', 17.4, -12),

  // Bazaar square: the well and two stalls
  box('mid-well', -2, 4, { x: 2.4, y: 1, z: 2.4 }, 'stone', 'concrete'),
  ...stall('mid-stall-1', 5, 12, 1),
  ...stall('mid-stall-2', -10.3, -4, -1),
  crate('mid-crate', -11.4, 2),

  // Caravanserai (site B): crates, a trough and the arcade
  crate('b-crate-1', 26, 8, 1.2),
  crate('b-crate-2', 27.2, 8, 1.2),
  metalCrate('b-crate-metal', 24, 13),
  box('b-trough', 22.5, 2.5, { x: 3, y: 0.8, z: 1 }, 'stone', 'concrete'),
  ...ARCADE_PILLAR_ZS.map((z, i) =>
    box(`arcade-pillar-${i + 1}`, ARCADE_X, z, { x: 0.6, y: ARCADE_PILLAR_HEIGHT, z: 0.6 }, 'plaster', 'concrete'),
  ),
  box('arcade-roof', 34.5, 10, { x: 3, y: 0.3, z: 20 }, 'plaster', 'concrete', ARCADE_PILLAR_HEIGHT),

  // Market street (south): stalls along the town wall, crates along the houses
  ...stall('market-stall-1', -12, 36, 1),
  ...stall('market-stall-2', 0, 36, 1),
  ...stall('market-stall-3', 12, 36, 1),
  crate('market-crate-1', -6, 28.5),
  crate('market-crate-2', 18, 28.6, 1.2),
  crate('alley-t-crate', -12.6, 18),
];

const solids: MapBox[] = [
  { id: 'ground', center: { x: 0, y: -0.5, z: 0 }, size: { x: 80, y: 1, z: 80 }, surface: 'sand', look: 'sand' },
  ...layoutSolids(PLAN),
  ...details,
];

// Five on each side, 1.5 m apart; the attackers face north-east, the defenders south-west (D-038).
const ATTACK_SPAWN = { x: -31, z: 30.5 } as const;
const DEFENSE_SPAWN = { x: 22, z: -28 } as const;
const SPAWN_SPACING = 1.5;
const SPAWNS_PER_SIDE = 5;
const NORTH_EAST = -Math.PI / 4;
const SOUTH_WEST = (3 * Math.PI) / 4;

export const SAROB: MapDefinition = {
  id: 'sarob',
  name: 'Sarob',
  solids,
  spawns: [
    ...Array.from({ length: SPAWNS_PER_SIDE }, (_, i) => ({
      position: { x: ATTACK_SPAWN.x + i * SPAWN_SPACING, y: 0, z: ATTACK_SPAWN.z },
      yaw: NORTH_EAST,
      team: 'attack' as const,
    })),
    ...Array.from({ length: SPAWNS_PER_SIDE }, (_, i) => ({
      position: { x: DEFENSE_SPAWN.x + i * SPAWN_SPACING, y: 0, z: DEFENSE_SPAWN.z },
      yaw: SOUTH_WEST,
      team: 'defense' as const,
    })),
  ],
  killY: -30,
  // The defenders until the bots (D-034): two at A (one on the tower), one in the bazaar, two at B.
  targets: [
    { id: 'sarob-a-site', position: { x: -4, y: 0, z: -30.5 }, yaw: SOUTH_WEST, armor: 100, helmet: true },
    { id: 'sarob-a-tower', position: { x: TOWER.x + 1.5, y: TOWER.height, z: TOWER.z - 1 }, yaw: (-3 * Math.PI) / 4, armor: 100 },
    { id: 'sarob-mid', position: { x: 5, y: 0, z: -1 }, yaw: SOUTH_WEST },
    { id: 'sarob-b-site', position: { x: 30.5, y: 0, z: 6 }, yaw: Math.PI / 2, armor: 100, helmet: true },
    { id: 'sarob-b-arcade', position: { x: 35, y: 0, z: 17 }, yaw: SOUTH_WEST, armor: 100 },
  ],
  // Both on the ground, reaching below the floor (feet on the sand or on a crate are inside).
  bombsites: [
    { id: 'A', center: { x: -8, y: 1, z: -27 }, size: { x: 12, y: 3, z: 10 } },
    { id: 'B', center: { x: 27, y: 1, z: 10 }, size: { x: 12, y: 3, z: 12 } },
  ],
  // Each side buys in its whole spawn yard.
  buyZones: [
    { team: 'attack', center: { x: -28, y: 1, z: 30 }, size: { x: 16, y: 3, z: 12 } },
    { team: 'defense', center: { x: 26, y: 1, z: -28 }, size: { x: 20, y: 3, z: 16 } },
  ],
  environment: {
    skyColor: '#b4cfe6',
    fogColor: '#e3d2aa',
    fogNear: 60,
    fogFar: 170,
    // Afternoon sun from the south-west: shadows fall to the north-east.
    sunDirection: { x: -0.45, y: 0.8, z: 0.4 },
    shadowExtent: 60,
  },
};

/** Named reference points of Sarob (tests, debugging). */
export const SAROB_LANDMARKS = {
  attackSpawn: { x: ATTACK_SPAWN.x, y: 0, z: ATTACK_SPAWN.z },
  defenseSpawn: { x: DEFENSE_SPAWN.x, y: 0, z: DEFENSE_SPAWN.z },
  /** Centres of the sites on the ground. */
  siteA: { x: -8, y: 0, z: -27 },
  siteB: { x: 27, y: 0, z: 10 },
  /** The bazaar's well. */
  well: { x: -2, y: 0, z: 4 },
  /** Waypoints from the attackers' spawn to site A along the long west street, through its gate into the yard. */
  longStreetRoute: [
    { x: -32, y: 0, z: 22 },
    { x: -32, y: 0, z: -22 },
    { x: -22, y: 0, z: -22 },
  ],
  /** Waypoints from the attackers' spawn to site B along the market street and through the caravanserai gate. */
  marketRoute: [
    { x: 24, y: 0, z: 31 },
    { x: 24, y: 0, z: 20 },
  ],
  /** In front of the tower stairs, and the tower top. */
  towerStairsBottom: { x: TOWER_STAIRS_X, y: 0, z: TOWER_STAIRS_FRONT_Z + 3 },
  towerTop: { x: TOWER_STAIRS_X, y: TOWER.height, z: TOWER_STAIRS_FRONT_Z - 4.5 },
} as const;

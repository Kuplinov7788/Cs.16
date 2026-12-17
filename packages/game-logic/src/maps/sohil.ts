import type { MapBox, MapDefinition, SolidLook, SurfaceMaterial, Vec3 } from '@tactical/shared';
import { layoutSolids, stairs, type LayoutPlan } from './build.ts';

/**
 * "Sohil" (shore) — Map 2, an original coastal village of the Mediterranean kind (TASK 015, D-009): white lime-washed
 * houses with tiled roofs, cobbled lanes only one house wide. 72 × 88 m inside the cliff wall, north–south.
 * The attackers start in the south, the defenders in the north. Site A is the harbour in the north-east: an open quay
 * with a raised loading deck (stairs) and cargo; site B is the olive yard in the west with the press. In the middle a
 * small plaza. The attackers reach A along the quay road by the east wall (the long lane) or through the plaza and the
 * east alley; B along the west street or through the plaza and the west alley. The defenders have their own short
 * ways to both sites (north street, west lane, a passage) — they get there well before the attackers (test).
 *
 * Plan (4 m cells, north up): W cliff wall · H tall house · h low house · s harbour warehouse · . floor.
 */
const PLAN: LayoutPlan = {
  cell: 4,
  originX: -36,
  originZ: -44,
  open: '.',
  rows: [
    //        x: −36 … +36
    'WWWWWWWWWWWWWWWWWW', // z −44
    'W.............sssW', //   −40  north street
    'W.HHHH.....s.....W', //   −36  west lane · defenders' yard · harbour (A)
    'W.HHHH.....s.....W', //   −32
    'W.H........s.....W', //   −28  defenders' passage to B
    'W.H.hhhh.hhs.....W', //   −24  defenders' alley to the plaza
    'W....hhh.hhs.....W', //   −20  olive yard (B)
    'W....hhh.HHHH.HH.W', //   −16  east alley's way into A · quay road
    'W..........hh.HH.W', //   −12  west alley · plaza
    'W....hh.......HH.W', //    −8  plaza · east alley
    'W....hh....HHHHH.W', //    −4
    'W.hhhhhhh.HHHHHH.W', //     0  west street · mid street · quay road
    'W.HHHhhhh.hhHHHH.W', //     4
    'W.HHHhhhh.hhHHHH.W', //     8
    'W.hhhHHHH.HHhhhh.W', //    12
    'W.hhhHHHH.HHhhhh.W', //    16
    'W.hhhHHHH.HHhhhh.W', //    20
    'W................W', //    24  south street
    'Whhhh........hhhhW', //    28  attackers' yard
    'Whhhh........hhhhW', //    32
    'Whhhh........hhhhW', //    36
    'WWWWWWWWWWWWWWWWWW', //    40
  ],
  blocks: {
    W: { prefix: 'cliff', height: 9, look: 'stone', surface: 'concrete' },
    H: { prefix: 'house', height: 7, look: 'whitewash', surface: 'concrete', roof: { look: 'roofTile', thickness: 0.3 } },
    h: { prefix: 'low-house', height: 5, look: 'whitewash', surface: 'concrete', roof: { look: 'roofTile', thickness: 0.3 } },
    s: { prefix: 'warehouse', height: 6, look: 'plaster', surface: 'concrete' },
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

const SHUTTER_THICKNESS = 0.08;
/**
 * A painted door or window shutter on a house wall: decoration only (no collider), standing proud of the wall by its
 * thickness. `face` is the wall's outer plane: `x` — a wall facing ±X at that x, `z` — facing ±Z; `out` is the
 * direction the wall faces (into the street).
 */
const shutter = (
  id: string,
  face: { readonly x: number; readonly out: 1 | -1; readonly along: number } | { readonly z: number; readonly out: 1 | -1; readonly along: number },
  width: number,
  height: number,
  y0: number,
): MapBox => {
  const onX = 'x' in face;
  const offset = (face.out * SHUTTER_THICKNESS) / 2;
  return {
    ...box(
      id,
      onX ? face.x + offset : face.along,
      onX ? face.along : face.z + offset,
      onX ? { x: SHUTTER_THICKNESS, y: height, z: width } : { x: width, y: height, z: SHUTTER_THICKNESS },
      'shutter',
      'wood',
      y0,
    ),
    collision: false,
  };
};
const door = (id: string, face: Parameters<typeof shutter>[1]) => shutter(id, face, 1.3, 2.3, 0);
const shutterWindow = (id: string, face: Parameters<typeof shutter>[1]) => shutter(id, face, 1.1, 1.3, 3);

// Site A's loading deck: a 2 m stone platform in the harbour's north-east corner, stairs climbing east to it.
const DECK = { x: 28, z: -32, size: 8, height: 2 } as const;
const DECK_STAIRS = { x: 21, z: -32, steps: 6, tread: 0.5, width: 3 } as const; // x = the lowest step's front edge

const details: MapBox[] = [
  // Attackers' yard and the south street
  crate('t-crate', 10, 37, 1.2),
  crate('south-crate', -10, 25.2),
  metalCrate('south-crate-metal', 20, 24.7, { x: 1.4, y: 1.2, z: 1.4 }),

  // West street and the quay road (the long lane): cover along the walls
  crate('west-crate-1', -31.4, 10),
  crate('west-crate-2', -31.3, 19, 1.2),
  crate('lane-crate-1', 31.4, 14),
  crate('lane-crate-2', 31.3, 2, 1.2),
  crate('lane-crate-3', 28.7, -6, 1.2),

  // The plaza (mid): a stone planter, a crate, a hand cart
  box('mid-planter', 0, -6, { x: 2.4, y: 0.8, z: 2.4 }, 'stone', 'concrete'),
  crate('mid-crate', -6.4, -1.4),
  box('mid-cart', 6, -10.6, { x: 1.6, y: 1.1, z: 2.6 }, 'woodCrate', 'wood'),

  // The harbour (site A): the loading deck and its stairs, cargo, a low quay wall
  box('deck', DECK.x, DECK.z, { x: DECK.size, y: DECK.height, z: DECK.size }, 'stone', 'concrete'),
  ...stairs({
    id: 'deck-stairs',
    climb: 'east',
    x: DECK_STAIRS.x,
    z: DECK_STAIRS.z,
    width: DECK_STAIRS.width,
    rise: DECK.height,
    steps: DECK_STAIRS.steps,
    tread: DECK_STAIRS.tread,
    look: 'stone',
    surface: 'concrete',
  }),
  crate('a-crate-1', 15, -21, 1.2),
  crate('a-crate-2', 16.2, -21, 1.2),
  crate('a-crate-3', 15.6, -21, 1.2, 1.2),
  metalCrate('a-container', 25, -19, { x: 2.4, y: 2.4, z: 4 }),
  box('a-wall', 14.5, -30.5, { x: 5, y: 1.1, z: 0.5 }, 'stone', 'concrete'),
  metalCrate('a-crate-metal', 13.4, -34.5),

  // North street and the defenders' yard
  crate('north-crate', -20, -38.3),
  crate('d-crate', 6, -34),
  metalCrate('d-tank', -10, -34.9, { x: 2, y: 2, z: 2 }),

  // The olive yard (site B): the press with its stone wheel, crates and barrels, a low wall
  box('b-press', -25, -13, { x: 2.4, y: 1, z: 2.4 }, 'stone', 'concrete'),
  box('b-press-wheel', -25, -13, { x: 1.6, y: 0.6, z: 0.5 }, 'stone', 'concrete', 1),
  crate('b-crate-1', -30.4, -6, 1.2),
  crate('b-crate-2', -29.2, -6, 1.2),
  metalCrate('b-barrel-1', -18.6, -18.6, { x: 0.9, y: 1.2, z: 0.9 }),
  metalCrate('b-barrel-2', -17.5, -18.6, { x: 0.9, y: 1.2, z: 0.9 }),
  box('b-wall', -21, -2.4, { x: 5, y: 1.1, z: 0.5 }, 'stone', 'concrete'),

  // Painted doors and shutters on the streets (decoration)
  door('door-mid-1', { x: 0, out: 1, along: 10 }),
  door('door-mid-2', { x: 4, out: -1, along: 18 }),
  shutterWindow('window-mid-1', { x: 4, out: -1, along: 6 }),
  shutterWindow('window-mid-2', { x: 0, out: 1, along: 15 }),
  shutterWindow('window-plaza-1', { z: -12, out: 1, along: 2 }),
  shutterWindow('window-plaza-2', { z: -12, out: 1, along: 6 }),
  door('door-plaza', { x: -8, out: 1, along: -6 }),
  shutterWindow('window-lane-1', { x: 28, out: 1, along: -10 }),
  shutterWindow('window-lane-2', { x: 28, out: 1, along: 6 }),
  door('door-lane', { x: 28, out: 1, along: 18 }),
  door('door-south-1', { z: 24, out: 1, along: -20 }),
  door('door-south-2', { z: 24, out: 1, along: 18 }),
  shutterWindow('window-south-1', { z: 24, out: 1, along: -6 }),
  shutterWindow('window-south-2', { z: 28, out: -1, along: 24 }),
  door('door-west', { x: -28, out: -1, along: 6 }),
  shutterWindow('window-west', { x: -28, out: -1, along: 16 }),
  shutterWindow('window-yard', { x: -12, out: 1, along: -30 }),
  door('door-b', { x: -16, out: -1, along: -16 }),
];

const solids: MapBox[] = [
  { id: 'ground', center: { x: 0, y: -0.5, z: 0 }, size: { x: 72, y: 1, z: 88 }, surface: 'concrete', look: 'cobble' },
  ...layoutSolids(PLAN),
  ...details,
];

// Five on each side, 1.5 m apart; the attackers face north, the defenders south (D-038).
const ATTACK_SPAWN = { x: -3, z: 34 } as const;
const DEFENSE_SPAWN = { x: -5, z: -31 } as const;
const SPAWN_SPACING = 1.5;
const SPAWNS_PER_SIDE = 5;
const NORTH = 0;
const SOUTH = Math.PI;
const SOUTH_WEST = (3 * Math.PI) / 4;
const SOUTH_EAST = (-3 * Math.PI) / 4;

export const SOHIL: MapDefinition = {
  id: 'sohil',
  name: 'Sohil',
  solids,
  spawns: [
    ...Array.from({ length: SPAWNS_PER_SIDE }, (_, i) => ({
      position: { x: ATTACK_SPAWN.x + i * SPAWN_SPACING, y: 0, z: ATTACK_SPAWN.z },
      yaw: NORTH,
      team: 'attack' as const,
    })),
    ...Array.from({ length: SPAWNS_PER_SIDE }, (_, i) => ({
      position: { x: DEFENSE_SPAWN.x + i * SPAWN_SPACING, y: 0, z: DEFENSE_SPAWN.z },
      yaw: SOUTH,
      team: 'defense' as const,
    })),
  ],
  killY: -30,
  // The defenders until the bots (D-034): two at A (one on the deck), one on the plaza, two at B.
  targets: [
    { id: 'sohil-a-site', position: { x: 17, y: 0, z: -26 }, yaw: SOUTH, armor: 100, helmet: true },
    { id: 'sohil-a-deck', position: { x: 29.5, y: DECK.height, z: -33.5 }, yaw: SOUTH_WEST, armor: 100 },
    { id: 'sohil-mid', position: { x: 6, y: 0, z: -2.5 }, yaw: SOUTH_WEST },
    { id: 'sohil-b-site', position: { x: -29, y: 0, z: -15.5 }, yaw: SOUTH_EAST, armor: 100, helmet: true },
    { id: 'sohil-b-yard', position: { x: -21, y: 0, z: -18.5 }, yaw: SOUTH_WEST, armor: 100 },
  ],
  // Both on the ground, reaching below the floor (feet on the cobbles or on a crate are inside).
  bombsites: [
    { id: 'A', center: { x: 18, y: 1, z: -24 }, size: { x: 12, y: 3, z: 10 } },
    { id: 'B', center: { x: -24, y: 1, z: -10 }, size: { x: 12, y: 3, z: 12 } },
  ],
  // Each side buys in its whole spawn yard.
  buyZones: [
    { team: 'attack', center: { x: 0, y: 1, z: 34 }, size: { x: 24, y: 3, z: 12 } },
    { team: 'defense', center: { x: -2, y: 1, z: -30 }, size: { x: 20, y: 3, z: 12 } },
  ],
  environment: {
    skyColor: '#8cc4ec',
    fogColor: '#d6e4ec',
    fogNear: 60,
    fogFar: 170,
    // Morning sun from the south-east, over the sea: shadows fall to the north-west.
    sunDirection: { x: 0.45, y: 0.8, z: 0.4 },
    shadowExtent: 60,
  },
};

/** Named reference points of Sohil (tests, debugging). */
export const SOHIL_LANDMARKS = {
  attackSpawn: { x: ATTACK_SPAWN.x, y: 0, z: ATTACK_SPAWN.z },
  defenseSpawn: { x: DEFENSE_SPAWN.x, y: 0, z: DEFENSE_SPAWN.z },
  /** Centres of the sites on the ground. */
  siteA: { x: 18, y: 0, z: -24 },
  siteB: { x: -24, y: 0, z: -10 },
  plaza: { x: 0, y: 0, z: -10 },
  /** Waypoints from the attackers' spawn to site A along the south street and the quay road (the long lane). */
  quayRoute: [
    { x: 14, y: 0, z: 26 },
    { x: 30, y: 0, z: 26 },
    { x: 30, y: 0, z: -23 },
  ],
  /** Waypoints from the attackers' spawn to site B up the mid street, across the plaza and through the west alley. */
  midRoute: [
    { x: 2, y: 0, z: 26 },
    { x: 2, y: 0, z: -10 },
    { x: -14, y: 0, z: -10 },
  ],
  /** Waypoints from the attackers' spawn to site A up the mid street, across the plaza and north through the east alley. */
  midToARoute: [
    { x: 2, y: 0, z: 26 },
    { x: 2, y: 0, z: -6 },
    { x: 18, y: 0, z: -6 },
    { x: 18, y: 0, z: -20 },
  ],
  /** In front of the deck stairs, and the deck top. */
  deckStairsBottom: { x: DECK_STAIRS.x - 3, y: 0, z: DECK_STAIRS.z },
  deckTop: { x: DECK.x - 2, y: DECK.height, z: DECK.z },
} as const;

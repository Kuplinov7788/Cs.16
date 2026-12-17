import type { MapBox, MapDefinition } from '@tactical/shared';

/**
 * "Training Yard" — original prototype map used to test movement and physics (TASK 001–003).
 * Layout (top view, -Z is north): the attackers' spawn in the south, cover and crates in the centre,
 * a ramp platform (NE, bombsite B on top), a stair platform (NW), a crouch-only tunnel (E), a shooting lane with
 * three training targets in the north (TASK 006), bombsite A west of it and the defenders' spawn east of it (D-038).
 */

const WALL_HEIGHT = 4;
const HALF = 24; // inner half size of the yard, m

// Ramp: rises from z = -3 (y = 0) to z = -9 (y = 2) at x = 14.
const RAMP_RISE = 2;
const RAMP_RUN = 6;
const RAMP_THICKNESS = 0.4;
const RAMP_ANGLE = Math.atan2(RAMP_RISE, RAMP_RUN);
const RAMP_LENGTH = Math.hypot(RAMP_RISE, RAMP_RUN) + 0.2; // small overlap into the platform

// Crouch tunnel: clear height between floor and roof.
const TUNNEL_CLEARANCE = 1.4;

// First defenders' spawn, by the north wall east of the shooting lane (the second one is 3 m further east).
const DEFENSE_SPAWN = { x: 6, y: 0, z: -22.5 } as const;

// Stairs: 6 visual steps (0.333 m risers, 0.5 m treads) from z = -6 to z = -9.
// Rapier's autostep hitches for a few ticks on every step (bug-report.md BR-003), so — as is common in the
// genre — the steps are visual only and an invisible "clip ramp" through their front edges carries the player.
const STAIR_STEPS = 6;
const STAIR_RISER = RAMP_RISE / STAIR_STEPS;
const STAIR_TREAD = 0.5;
const stairs: MapBox[] = Array.from({ length: STAIR_STEPS }, (_, i) => {
  const step = i + 1;
  const height = step * STAIR_RISER;
  return {
    id: `stair-${step}`,
    center: { x: -14, y: height / 2, z: -6 - (step - 0.5) * STAIR_TREAD },
    size: { x: 3, y: height, z: STAIR_TREAD },
    surface: 'concrete',
    look: 'stone',
    // The top step is flush with the platform and keeps its collider; the others are under the clip ramp.
    collision: step === STAIR_STEPS,
  };
});

// Clip ramp through the front edges of the steps: from (z = -5.5, y = 0) to (z = -8.5, y = 2).
const CLIP_RUN = (STAIR_STEPS - 1) * STAIR_TREAD + STAIR_TREAD; // 3 m
const CLIP_ANGLE = Math.atan2(RAMP_RISE, CLIP_RUN);
const CLIP_THICKNESS = 0.2;
const stairsClip: MapBox = {
  id: 'stairs-clip',
  center: {
    x: -14,
    y: RAMP_RISE / 2 - (CLIP_THICKNESS / 2) * Math.cos(CLIP_ANGLE),
    z: -5.5 - CLIP_RUN / 2 - (CLIP_THICKNESS / 2) * Math.sin(CLIP_ANGLE),
  },
  size: { x: 3, y: CLIP_THICKNESS, z: Math.hypot(RAMP_RISE, CLIP_RUN) + 0.05 },
  rotation: { x: CLIP_ANGLE, y: 0, z: 0 },
  surface: 'concrete',
  look: 'stone',
  visible: false,
};

const solids: MapBox[] = [
  // Ground and perimeter
  { id: 'ground', center: { x: 0, y: -0.5, z: 0 }, size: { x: 56, y: 1, z: 56 }, surface: 'sand', look: 'sand' },
  {
    id: 'wall-north',
    center: { x: 0, y: WALL_HEIGHT / 2, z: -HALF - 0.5 },
    size: { x: 2 * HALF + 2, y: WALL_HEIGHT, z: 1 },
    surface: 'concrete',
    look: 'plaster',
  },
  {
    id: 'wall-south',
    center: { x: 0, y: WALL_HEIGHT / 2, z: HALF + 0.5 },
    size: { x: 2 * HALF + 2, y: WALL_HEIGHT, z: 1 },
    surface: 'concrete',
    look: 'plaster',
  },
  {
    id: 'wall-west',
    center: { x: -HALF - 0.5, y: WALL_HEIGHT / 2, z: 0 },
    size: { x: 1, y: WALL_HEIGHT, z: 2 * HALF },
    surface: 'concrete',
    look: 'plaster',
  },
  {
    id: 'wall-east',
    center: { x: HALF + 0.5, y: WALL_HEIGHT / 2, z: 0 },
    size: { x: 1, y: WALL_HEIGHT, z: 2 * HALF },
    surface: 'concrete',
    look: 'plaster',
  },

  // Central concrete pad (surface detection test: sand -> concrete)
  { id: 'pad', center: { x: 0, y: 0.05, z: 0 }, size: { x: 10, y: 0.1, z: 10 }, surface: 'concrete', look: 'concrete' },

  // Crates
  { id: 'crate-1', center: { x: 4, y: 0.5, z: -4 }, size: { x: 1, y: 1, z: 1 }, surface: 'wood', look: 'woodCrate' },
  { id: 'crate-2', center: { x: 5.05, y: 0.5, z: -4 }, size: { x: 1, y: 1, z: 1 }, surface: 'wood', look: 'woodCrate' },
  { id: 'crate-3', center: { x: 4.5, y: 1.5, z: -4 }, size: { x: 1, y: 1, z: 1 }, surface: 'wood', look: 'woodCrate' },
  {
    id: 'crate-big',
    center: { x: -5, y: 0.6, z: -6 },
    size: { x: 1.2, y: 1.2, z: 1.2 },
    surface: 'wood',
    look: 'woodCrate',
  },
  {
    id: 'crate-metal',
    center: { x: -6.5, y: 0.5, z: 2 },
    size: { x: 1, y: 1, z: 1 },
    surface: 'metal',
    look: 'metalCrate',
  },

  // Cover wall and pillar
  { id: 'cover-wall', center: { x: 0, y: 0.6, z: -10 }, size: { x: 8, y: 1.2, z: 0.4 }, surface: 'concrete', look: 'concrete' },
  { id: 'pillar', center: { x: 8, y: 2, z: 4 }, size: { x: 1.5, y: 4, z: 1.5 }, surface: 'concrete', look: 'concrete' },

  // L-shaped inner wall (west)
  { id: 'l-wall-a', center: { x: -10, y: 1.5, z: 6 }, size: { x: 0.5, y: 3, z: 8 }, surface: 'concrete', look: 'plaster' },
  { id: 'l-wall-b', center: { x: -7, y: 1.5, z: 10 }, size: { x: 6, y: 3, z: 0.5 }, surface: 'concrete', look: 'plaster' },

  // Ramp platform (north-east)
  { id: 'platform-east', center: { x: 14, y: 1, z: -12 }, size: { x: 6, y: 2, z: 6 }, surface: 'concrete', look: 'stone' },
  {
    id: 'ramp',
    center: {
      x: 14,
      y: RAMP_RISE / 2 - (RAMP_THICKNESS / 2) * Math.cos(RAMP_ANGLE),
      z: -3 - RAMP_RUN / 2 - (RAMP_THICKNESS / 2) * Math.sin(RAMP_ANGLE),
    },
    size: { x: 3, y: RAMP_THICKNESS, z: RAMP_LENGTH },
    rotation: { x: RAMP_ANGLE, y: 0, z: 0 },
    surface: 'wood',
    look: 'concrete',
  },

  // Stair platform (north-west)
  { id: 'platform-west', center: { x: -14, y: 1, z: -12 }, size: { x: 6, y: 2, z: 6 }, surface: 'concrete', look: 'stone' },
  ...stairs,
  stairsClip,

  // Crouch-only tunnel (east): 3 m wide inside, 4 m long
  {
    id: 'tunnel-roof',
    center: { x: 14, y: TUNNEL_CLEARANCE + 0.15, z: 8 },
    size: { x: 3.6, y: 0.3, z: 4 },
    surface: 'concrete',
    look: 'concrete',
  },
  {
    id: 'tunnel-left',
    center: { x: 12.35, y: TUNNEL_CLEARANCE / 2, z: 8 },
    size: { x: 0.3, y: TUNNEL_CLEARANCE, z: 4 },
    surface: 'concrete',
    look: 'stone',
  },
  {
    id: 'tunnel-right',
    center: { x: 15.65, y: TUNNEL_CLEARANCE / 2, z: 8 },
    size: { x: 0.3, y: TUNNEL_CLEARANCE, z: 4 },
    surface: 'concrete',
    look: 'stone',
  },
];

export const TRAINING_GROUND: MapDefinition = {
  id: 'training',
  name: 'Training Yard',
  solids,
  // Attackers in the south facing north; defenders by the north wall facing south (D-038). The player is always an
  // attacker against the targets (D-034); the defenders' spawn is there for a swap of sides and for the bots.
  spawns: [
    { position: { x: 0, y: 0, z: 18 }, yaw: 0, team: 'attack' },
    { position: { x: 4, y: 0, z: 18 }, yaw: 0, team: 'attack' },
    { position: DEFENSE_SPAWN, yaw: Math.PI, team: 'defense' },
    { position: { x: DEFENSE_SPAWN.x + 3, y: 0, z: DEFENSE_SPAWN.z }, yaw: Math.PI, team: 'defense' },
  ],
  killY: -30,
  // Shooting lane behind the cover wall, facing the spawn (yaw π = +Z). The middle one is straight ahead of
  // spawn #0 at eye height (36 m), so a shot fired right after spawning hits it.
  targets: [
    // Protection differs, so the damage model can be compared in one session (D-029).
    { id: 'target-near', position: { x: 2.5, y: 0, z: -14 }, yaw: Math.PI },
    { id: 'target-mid', position: { x: 0, y: 0, z: -18 }, yaw: Math.PI, armor: 100, helmet: true },
    { id: 'target-far', position: { x: -2.5, y: 0, z: -22 }, yaw: Math.PI, armor: 100 },
  ],
  // Site A west of the shooting lane (D-035): open ground, reached from the spawn around the crates and the cover
  // wall. The box reaches below the floor, so feet standing on the sand are inside it. Site B is on top of the ramp
  // platform (D-038): only feet on the platform (y = 2) are inside, not on the sand beside it.
  bombsites: [
    { id: 'A', center: { x: -7, y: 1, z: -19 }, size: { x: 6, y: 3, z: 6 } },
    { id: 'B', center: { x: 14, y: RAMP_RISE + 0.5, z: -12 }, size: { x: 5, y: 3, z: 5 } },
  ],
  // Each side buys around its spawns (D-037): the attackers from the south wall to a few steps north of their spawn
  // line, the defenders in the north-east corner.
  buyZones: [
    { team: 'attack', center: { x: 2, y: 1, z: 19.5 }, size: { x: 14, y: 3, z: 9 } },
    { team: 'defense', center: { x: 7.5, y: 1, z: -21.5 }, size: { x: 8, y: 3, z: 5 } },
  ],
  environment: {
    skyColor: '#9cc3e4',
    fogColor: '#d9c9a3',
    fogNear: 45,
    fogFar: 140,
    sunDirection: { x: 0.45, y: 0.8, z: 0.35 },
    shadowExtent: 34,
  },
};

/** Named reference points of this map (used by tests and debugging). */
export const TRAINING_GROUND_LANDMARKS = {
  spawn: { x: 0, y: 0, z: 18 },
  southWallInnerZ: HALF,
  rampBottom: { x: 14, y: 0, z: -1.5 },
  platformTopY: RAMP_RISE,
  stairsBottom: { x: -14, y: 0, z: -4.5 },
  tunnelEntrance: { x: 14, y: 0, z: 11.5 },
  tunnelCenter: { x: 14, y: 0, z: 8 },
  tunnelClearance: TUNNEL_CLEARANCE,
  concretePadCenter: { x: 0, y: 0.1, z: 0 },
  /** Target straight ahead of spawn #0. */
  targetAhead: { id: 'target-mid', position: { x: 0, y: 0, z: -18 } },
  northWallInnerZ: -HALF,
  /** Centre of bombsite A on the ground. */
  bombsiteA: { x: -7, y: 0, z: -19 },
  /** Centre of bombsite B on top of the ramp platform. */
  bombsiteB: { x: 14, y: RAMP_RISE, z: -12 },
  /** First defenders' spawn. */
  defenseSpawn: DEFENSE_SPAWN,
} as const;

import type { CharacterMoveResult, MapBox, MapDefinition, Vec3 } from '@tactical/shared';
import { DEFAULT_PHYSICS_CONFIG } from '@tactical/shared';
import type { CharacterBody, PhysicsWorld } from '../src/index.ts';

export const DT = 1 / DEFAULT_PHYSICS_CONFIG.tickRate;
const G = DEFAULT_PHYSICS_CONFIG.gravity;

export const box = (
  id: string,
  center: Vec3,
  size: Vec3,
  extra: Partial<Pick<MapBox, 'rotation' | 'surface'>> = {},
): MapBox => ({ id, center, size, surface: extra.surface ?? 'concrete', look: 'concrete', ...(extra.rotation ? { rotation: extra.rotation } : {}) });

/** Flat test arena: 40 x 40 m ground (top at y = 0) plus the given solids. */
export const arena = (solids: MapBox[] = []): MapDefinition => ({
  id: 'test-arena',
  name: 'Test arena',
  solids: [box('ground', { x: 0, y: -0.5, z: 0 }, { x: 40, y: 1, z: 40 }, { surface: 'sand' }), ...solids],
  spawns: [{ position: { x: 0, y: 0, z: 0 }, yaw: 0 }],
  killY: -20,
  environment: {
    skyColor: '#000',
    fogColor: '#000',
    fogNear: 1,
    fogFar: 2,
    sunDirection: { x: 0, y: 1, z: 0 },
    shadowExtent: 10,
  },
});

/**
 * Drives a character with a constant horizontal velocity plus gravity for `seconds`,
 * stepping the world every tick (same contract as the game runtime).
 */
export const drive = (
  physics: PhysicsWorld,
  character: CharacterBody,
  seconds: number,
  horizontal: { x: number; z: number } = { x: 0, z: 0 },
  initialVy = 0,
): { last: CharacterMoveResult; history: CharacterMoveResult[] } => {
  const ticks = Math.round(seconds / DT);
  let vy = initialVy;
  let grounded = false;
  const history: CharacterMoveResult[] = [];
  let last: CharacterMoveResult | undefined;
  for (let i = 0; i < ticks; i++) {
    // Same rule as game-logic stepMovement: no gravity push while grounded (snap-to-ground holds contact).
    if (i > 0 || initialVy === 0) vy = grounded && vy <= 0 ? 0 : vy - G * DT;
    last = character.move({ x: horizontal.x * DT, y: vy * DT, z: horizontal.z * DT });
    grounded = last.grounded;
    if (grounded && vy < 0) vy = 0;
    if (last.hitCeiling && vy > 0) vy = 0;
    physics.step();
    history.push(last);
  }
  if (!last) throw new Error('drive: no ticks');
  return { last, history };
};

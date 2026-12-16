import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  EMPTY_MOVEMENT_INPUT,
  horizontalLength,
  type MapBox,
  type MapDefinition,
  type MovementInput,
  type PlayerMovementState,
} from '@tactical/shared';
import { createMovementState, stepMovement } from '@tactical/game-logic';
import { PhysicsWorld, type CharacterBody } from '@tactical/game-physics';

/**
 * Integration of the real movement model (game-logic) with the real Rapier character (game-physics),
 * on small purpose-built maps. Covers behaviour that neither package can see on its own.
 */
const TICK = 1 / DEFAULT_PHYSICS_CONFIG.tickRate;
const ctx = { movement: DEFAULT_MOVEMENT_CONFIG, physics: DEFAULT_PHYSICS_CONFIG };

const solid = (id: string, center: MapBox['center'], size: MapBox['size'], rotation?: MapBox['rotation']): MapBox => ({
  id,
  center,
  size,
  surface: 'concrete',
  look: 'concrete',
  ...(rotation ? { rotation } : {}),
});

const testMap = (solids: MapBox[]): MapDefinition => ({
  id: 'integration',
  name: 'Integration',
  solids: [solid('ground', { x: 0, y: -0.5, z: 0 }, { x: 40, y: 1, z: 40 }), ...solids],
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

let physics: PhysicsWorld | null = null;
afterEach(() => {
  physics?.dispose();
  physics = null;
});

const setup = async (solids: MapBox[]): Promise<{ p: PhysicsWorld; c: CharacterBody }> => {
  physics = await PhysicsWorld.create();
  physics.loadMap(testMap(solids));
  return { p: physics, c: physics.createCharacter({ x: 0, y: 0, z: 0 }) };
};

const run = (
  p: PhysicsWorld,
  c: CharacterBody,
  state: PlayerMovementState,
  seconds: number,
  input: Partial<MovementInput>,
): PlayerMovementState => {
  let s = state;
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    s = stepMovement(s, { ...EMPTY_MOVEMENT_INPUT, yaw: 0, ...input }, c, ctx, TICK);
    p.step();
  }
  return s;
};

describe('movement + Rapier integration', () => {
  it('pushing into an unclimbable slope keeps the stored velocity at the real speed (BR-002)', async () => {
    const steep = (60 * Math.PI) / 180;
    const { p, c } = await setup([
      solid('steep', { x: 0, y: 1.5, z: -3 - 1.5 / Math.tan(steep) }, { x: 3, y: 0.4, z: 3 / Math.sin(steep) }, {
        x: steep,
        y: 0,
        z: 0,
      }),
    ]);
    const s = run(p, c, createMovementState({ x: 0, y: 0, z: 0 }), 3, { forward: 1 });
    expect(s.position.y).toBeLessThan(0.6); // still cannot climb it
    expect(horizontalLength(s.velocity)).toBeLessThan(0.1); // was 4.20 m/s while barely moving
  });

  it('walks up curbs below the autostep height without stalling (BR-003)', async () => {
    const maxStep = DEFAULT_PHYSICS_CONFIG.character.autostepMaxHeight;
    for (const height of [0.15, 0.25, 0.3, 0.35, maxStep - 0.02, maxStep]) {
      // Curb face at z = -3, 4 m deep; the player starts at rest 3 m in front of it.
      const { p, c } = await setup([solid('curb', { x: 0, y: height / 2, z: -5 }, { x: 6, y: height, z: 4 })]);
      let s = createMovementState({ x: 0, y: 0, z: 0 });
      let stalled = 0;
      let onTopAt: number | null = null;
      for (let i = 0; i < 2 * DEFAULT_PHYSICS_CONFIG.tickRate; i++) {
        const before = s.position.z;
        s = run(p, c, s, TICK, { forward: 1 });
        const progress = (before - s.position.z) / TICK;
        if (s.position.z < -2.2 && s.position.z > -3.6 && progress < 0.25 * DEFAULT_MOVEMENT_CONFIG.walkSpeed) stalled++;
        if (onTopAt === null && s.grounded && s.position.y > height - 0.02) onTopAt = i;
      }
      // Before the fix: 0.3 m → 24 stalled ticks, 0.35 m → 41, 0.38 m → never on top (velocity collapsed on the edge).
      expect(stalled, `${height} m curb: stalled ticks`).toBeLessThanOrEqual(6);
      expect(onTopAt, `${height} m curb: reaches the top`).not.toBeNull();
      expect(s.position.z, `${height} m curb: keeps walking`).toBeLessThan(-6);
      physics?.dispose();
      physics = null;
    }
  });

  it('an edge just above the step height still blocks, and the stored speed drops to the real one (BR-003, BR-002)', async () => {
    const height = DEFAULT_PHYSICS_CONFIG.character.autostepMaxHeight + 0.08;
    const { p, c } = await setup([solid('ledge', { x: 0, y: height / 2, z: -5 }, { x: 6, y: height, z: 4 })]);
    const s = run(p, c, createMovementState({ x: 0, y: 0, z: 0 }), 2, { forward: 1 });
    expect(s.position.y).toBeLessThan(0.05); // not on top
    expect(s.position.z).toBeGreaterThan(-3); // in front of the face
    expect(horizontalLength(s.velocity)).toBeLessThan(0.1); // not the walking speed it cannot reach
  });

  it('a gentle ramp is still climbed at full walking speed', async () => {
    const gentle = Math.atan2(2, 6); // 18°
    const { p, c } = await setup([
      solid('ramp', { x: 0, y: 1 - 0.2 * Math.cos(gentle), z: -6 - 0.2 * Math.sin(gentle) }, { x: 3, y: 0.4, z: 6.5 }, {
        x: gentle,
        y: 0,
        z: 0,
      }),
      solid('top', { x: 0, y: 1, z: -12 }, { x: 3, y: 2, z: 6 }),
    ]);
    const s = run(p, c, createMovementState({ x: 0, y: 0, z: 0 }), 2.5, { forward: 1 });
    expect(s.position.y).toBeGreaterThan(1.9);
    expect(s.grounded).toBe(true);
    expect(horizontalLength(s.velocity)).toBeGreaterThan(DEFAULT_MOVEMENT_CONFIG.walkSpeed * 0.95);
  });

  it('never stands up under a ceiling where it would get stuck (BR-005)', async () => {
    for (const ceilingBottom of [1.81, 1.83, 1.85, 2.5]) {
      const { p, c } = await setup([solid('ceiling', { x: 0, y: ceilingBottom + 0.1, z: 0 }, { x: 10, y: 0.2, z: 10 })]);
      c.setStance('crouching');
      let s: PlayerMovementState = { ...createMovementState({ x: 0, y: 0, z: 0 }), stance: 'crouching', crouchAmount: 1 };
      s = run(p, c, s, 0.3, { crouch: true });
      const z0 = s.position.z;
      s = run(p, c, s, 1, { forward: 1 }); // crouch released: stand up if possible, then walk
      const moved = z0 - s.position.z;
      const label = `ceiling at ${ceilingBottom} m`;
      if (s.stance === 'standing') {
        expect(moved, label).toBeGreaterThan(3.5); // ~4 m at walking speed
      } else {
        expect(ceilingBottom, label).toBeLessThan(1.84);
        expect(moved, label).toBeGreaterThan(1.5); // ~2 m at crouch speed, not stuck
      }
      p.dispose();
      physics = null;
    }
  });
});

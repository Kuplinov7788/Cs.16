#!/usr/bin/env node
/**
 * Node smoke test (BR-008, D-031): the shared packages must run in plain Node, unbundled, exactly as the
 * future game server will use them (native TypeScript type stripping, no build step, no loader).
 * Imports every package and runs a short server-style simulation: map → physics → movement → a shot.
 * Usage: node scripts/check-node-import.mjs
 */
import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  EMPTY_MOVEMENT_INPUT,
} from '@tactical/shared';
import {
  DEFAULT_MAP_ID,
  MAPS,
  applyDamage,
  createHealthState,
  createMovementState,
  getMapDefinition,
  stepMovement,
  validateMapDefinition,
} from '@tactical/game-logic';
import { PhysicsWorld } from '@tactical/game-physics';

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
  if (!ok) failures.push(name);
};

for (const [id, definition] of Object.entries(MAPS)) {
  const problems = validateMapDefinition(definition);
  check(`game-logic: map "${id}" is valid`, problems.length === 0, problems.slice(0, 3).join('; '));
}
const map = getMapDefinition(DEFAULT_MAP_ID);

const physics = await PhysicsWorld.create(DEFAULT_PHYSICS_CONFIG);
try {
  physics.loadMap(map);
  const spawn = map.spawns[0];
  const character = physics.createCharacter(spawn.position);
  const ctx = { movement: DEFAULT_MOVEMENT_CONFIG, physics: DEFAULT_PHYSICS_CONFIG };
  const dt = 1 / DEFAULT_PHYSICS_CONFIG.tickRate;
  let state = createMovementState(spawn.position);
  for (let i = 0; i < DEFAULT_PHYSICS_CONFIG.tickRate; i++) {
    state = stepMovement(state, { ...EMPTY_MOVEMENT_INPUT, yaw: spawn.yaw, forward: 1 }, character, ctx, dt);
    physics.step();
  }
  const moved = Math.hypot(state.position.x - spawn.position.x, state.position.z - spawn.position.z);
  check('game-physics: Rapier WASM loads, the player walks 1 s on the map', state.grounded && moved > 1, `moved ${moved.toFixed(2)} m`);

  const down = physics.castBullet({ x: spawn.position.x, y: 5, z: spawn.position.z }, { x: 0, y: -1, z: 0 }, 20);
  check('game-physics: a bullet cast hits the ground', down !== null && Math.abs(down.point.y) < 0.05);
} finally {
  physics.dispose();
}

const hit = applyDamage(createHealthState(DEFAULT_COMBAT_CONFIG, 100, true), { damage: 100, zone: 'head', armorPenetration: 0.77 });
check('game-logic: damage model runs', hit.healthDamage === 77 && !hit.killed);

if (failures.length > 0) {
  console.error(`Node smoke test failed: ${failures.length} check(s).`);
  process.exit(1);
}
console.log('Node smoke test passed: packages run in plain Node.');

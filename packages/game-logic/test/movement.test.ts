import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  EMPTY_MOVEMENT_INPUT,
  horizontalLength,
  type MovementInput,
  type PlayerMovementState,
} from '@tactical/shared';
import { computeWishDirection, createMovementState, eyeHeightFor, stepMovement } from '../src/index.ts';
import { FakeCollider } from './fakeCollider.ts';

const ctx = { movement: DEFAULT_MOVEMENT_CONFIG, physics: DEFAULT_PHYSICS_CONFIG };
const DT = 1 / DEFAULT_PHYSICS_CONFIG.tickRate;

const input = (overrides: Partial<MovementInput>): MovementInput => ({ ...EMPTY_MOVEMENT_INPUT, ...overrides });

const simulate = (
  collider: FakeCollider,
  state: PlayerMovementState,
  seconds: number,
  inputFor: (tick: number) => MovementInput,
): { state: PlayerMovementState; history: PlayerMovementState[] } => {
  const ticks = Math.round(seconds / DT);
  const history: PlayerMovementState[] = [];
  let s = state;
  for (let i = 0; i < ticks; i++) {
    s = stepMovement(s, inputFor(i), collider, ctx, DT);
    history.push(s);
  }
  return { state: s, history };
};

const settle = (collider: FakeCollider): PlayerMovementState =>
  simulate(collider, createMovementState(collider.getFeetPosition()), 0.1, () => EMPTY_MOVEMENT_INPUT).state;

describe('computeWishDirection', () => {
  it('yaw 0 forward is -Z, right is +X', () => {
    const f = computeWishDirection(1, 0, 0);
    expect(f.x).toBeCloseTo(0);
    expect(f.z).toBeCloseTo(-1);
    const r = computeWishDirection(0, 1, 0);
    expect(r.x).toBeCloseTo(1);
    expect(r.z).toBeCloseTo(0);
  });

  it('turning left 90° makes forward -X', () => {
    const f = computeWishDirection(1, 0, Math.PI / 2);
    expect(f.x).toBeCloseTo(-1);
    expect(f.z).toBeCloseTo(0);
  });

  it('diagonal input is normalised (not faster)', () => {
    const d = computeWishDirection(1, 1, 0.3);
    expect(Math.hypot(d.x, d.z)).toBeCloseTo(1);
    expect(d.magnitude).toBe(1);
  });

  it('rejects non-finite input', () => {
    expect(computeWishDirection(Number.NaN, Number.POSITIVE_INFINITY, 0).magnitude).toBe(0);
  });
});

describe('stepMovement — ground movement', () => {
  it('lands and stays on the ground without input', () => {
    const collider = new FakeCollider({ x: 0, y: 0, z: 0 });
    const { state } = simulate(collider, createMovementState({ x: 0, y: 0, z: 0 }), 2, () => EMPTY_MOVEMENT_INPUT);
    expect(state.grounded).toBe(true);
    expect(state.position.y).toBe(0);
    expect(state.velocity.y).toBe(0);
  });

  it('accelerates smoothly to walk speed (not instantly)', () => {
    const collider = new FakeCollider({ x: 0, y: 0, z: 0 });
    const start = settle(collider);
    const { history } = simulate(collider, start, 1, () => input({ forward: 1 }));
    const firstSpeed = horizontalLength(history[0]!.velocity);
    expect(firstSpeed).toBeGreaterThan(0);
    expect(firstSpeed).toBeLessThan(DEFAULT_MOVEMENT_CONFIG.walkSpeed);
    const last = history[history.length - 1]!;
    expect(horizontalLength(last.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed, 5);
    expect(last.position.z).toBeLessThan(-3); // moved towards -Z
  });

  it('sprint reaches run speed, crouch reaches crouch speed', () => {
    const c1 = new FakeCollider({ x: 0, y: 0, z: 0 });
    const run = simulate(c1, settle(c1), 1, () => input({ forward: 1, sprint: true })).state;
    expect(horizontalLength(run.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.runSpeed, 5);

    const c2 = new FakeCollider({ x: 0, y: 0, z: 0 });
    const crouch = simulate(c2, settle(c2), 1, () => input({ forward: 1, crouch: true })).state;
    expect(crouch.stance).toBe('crouching');
    expect(horizontalLength(crouch.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.crouchSpeed, 5);

    const c3 = new FakeCollider({ x: 0, y: 0, z: 0 });
    const crouchSprint = simulate(c3, settle(c3), 1, () => input({ forward: 1, crouch: true, sprint: true })).state;
    expect(horizontalLength(crouchSprint.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.crouchSpeed, 5);
  });

  it('diagonal movement is not faster than straight movement', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    const s = simulate(c, settle(c), 1, () => input({ forward: 1, right: 1 })).state;
    expect(horizontalLength(s.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed, 5);
  });

  it('decelerates to a stop after input is released', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    const moving = simulate(c, settle(c), 1, () => input({ forward: 1, sprint: true })).state;
    const { history } = simulate(c, moving, 0.5, () => EMPTY_MOVEMENT_INPUT);
    expect(horizontalLength(history[0]!.velocity)).toBeGreaterThan(0); // not an instant stop
    expect(horizontalLength(history[history.length - 1]!.velocity)).toBe(0);
  });

  it('wall removes velocity into the wall', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 }, { wallX: 1 });
    const s = simulate(c, settle(c), 1, () => input({ right: 1 })).state;
    expect(s.position.x).toBeCloseTo(1 - DEFAULT_PHYSICS_CONFIG.character.radius);
    expect(s.velocity.x).toBeCloseTo(0);
  });
});

describe('stepMovement — jumping and falling', () => {
  it('jump reaches the configured height and lands again', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    const { history } = simulate(c, settle(c), 1.5, (tick) => input({ jump: tick === 0, jumpPressed: tick === 0 }));
    const apex = Math.max(...history.map((s) => s.position.y));
    // ±1%: the discrete integration must not overshoot the configured height (BR-017).
    expect(apex).toBeGreaterThan(DEFAULT_MOVEMENT_CONFIG.jumpHeight * 0.99);
    expect(apex).toBeLessThan(DEFAULT_MOVEMENT_CONFIG.jumpHeight * 1.01);
    const last = history[history.length - 1]!;
    expect(last.grounded).toBe(true);
    expect(last.position.y).toBe(0);
  });

  it('holding jump does not jump again in the air (no double jump)', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    const { history } = simulate(c, settle(c), 0.3, (tick) => input({ jump: true, jumpPressed: tick === 0 }));
    const upwardStarts = history.filter((s, i) => i > 0 && s.velocity.y > history[i - 1]!.velocity.y + 1);
    expect(upwardStarts).toHaveLength(0);
  });

  it('jump buffer: pressing jump shortly before landing still jumps', () => {
    const c = new FakeCollider({ x: 0, y: 0.3, z: 0 });
    let s = createMovementState({ x: 0, y: 0.3, z: 0 });
    // Fall: press jump while still airborne, a few ticks before touching down.
    let pressedAt = -1;
    for (let i = 0; i < 64; i++) {
      const press = pressedAt < 0 && s.position.y < 0.08 && !s.grounded;
      if (press) pressedAt = i;
      s = stepMovement(s, input({ jump: press, jumpPressed: press }), c, ctx, DT);
      if (pressedAt >= 0 && s.velocity.y > 1) break;
    }
    expect(pressedAt).toBeGreaterThanOrEqual(0);
    expect(s.velocity.y).toBeGreaterThan(1);
  });

  it('coyote time: jump right after walking off a ledge still works', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    let s = settle(c);
    // Simulate leaving the ground: teleport collider up so the next tick is airborne.
    c.teleport({ x: 0, y: 2, z: 0 });
    s = stepMovement({ ...s, position: { x: 0, y: 2, z: 0 } }, EMPTY_MOVEMENT_INPUT, c, ctx, DT);
    expect(s.grounded).toBe(false);
    s = stepMovement(s, input({ jump: true, jumpPressed: true }), c, ctx, DT);
    expect(s.velocity.y).toBeGreaterThan(1);
  });

  it('falling speed is capped at maxFallSpeed', () => {
    const c = new FakeCollider({ x: 0, y: 1000, z: 0 });
    const s = simulate(c, createMovementState({ x: 0, y: 1000, z: 0 }), 3, () => EMPTY_MOVEMENT_INPUT).state;
    expect(s.velocity.y).toBeCloseTo(-DEFAULT_MOVEMENT_CONFIG.maxFallSpeed);
  });

  it('keeps horizontal momentum in the air without input', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    let s = simulate(c, settle(c), 1, () => input({ forward: 1, sprint: true })).state;
    s = stepMovement(s, input({ jump: true, jumpPressed: true }), c, ctx, DT);
    const speedAtTakeoff = horizontalLength(s.velocity);
    s = simulate(c, s, 0.2, () => EMPTY_MOVEMENT_INPUT).state;
    expect(s.grounded).toBe(false);
    expect(horizontalLength(s.velocity)).toBeCloseTo(speedAtTakeoff, 5);
  });
});

describe('stepMovement — crouch', () => {
  it('crouch amount and eye height change smoothly', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 });
    const { history } = simulate(c, settle(c), 0.5, () => input({ crouch: true }));
    expect(history[0]!.crouchAmount).toBeGreaterThan(0);
    expect(history[0]!.crouchAmount).toBeLessThan(1);
    expect(history[history.length - 1]!.crouchAmount).toBe(1);
    expect(eyeHeightFor(1, DEFAULT_PHYSICS_CONFIG)).toBe(DEFAULT_PHYSICS_CONFIG.character.crouchingEyeHeight);
    expect(eyeHeightFor(0, DEFAULT_PHYSICS_CONFIG)).toBe(DEFAULT_PHYSICS_CONFIG.character.standingEyeHeight);
  });

  it('cannot stand up under a low ceiling', () => {
    const c = new FakeCollider({ x: 0, y: 0, z: 0 }, { ceilingY: 1.4 });
    let s = settle(c);
    s = simulate(c, s, 0.3, () => input({ crouch: true })).state;
    expect(s.stance).toBe('crouching');
    s = simulate(c, s, 0.3, () => EMPTY_MOVEMENT_INPUT).state; // crouch released
    expect(s.stance).toBe('crouching');
    expect(s.crouchAmount).toBe(1);
  });
});

describe('stepMovement — weapon speed scale', () => {
  it('the active weapon scales the walking speed; invalid scales are ignored', () => {
    const run = (scale: number) => {
      const c = new FakeCollider({ x: 0, y: 0, z: 0 });
      let s = settle(c);
      for (let i = 0; i < 64; i++) s = stepMovement(s, input({ forward: 1 }), c, ctx, DT, scale);
      return horizontalLength(s.velocity);
    };
    expect(run(0.88)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed * 0.88, 5);
    expect(run(Number.NaN)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed, 5);
    expect(run(-1)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed, 5);
  });
});

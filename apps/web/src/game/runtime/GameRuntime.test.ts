import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_USER_SETTINGS,
  EMPTY_MOVEMENT_INPUT,
  degToRad,
  horizontalLength,
  type MovementInput,
  type Vec3,
} from '@tactical/shared';
import { TRAINING_GROUND_LANDMARKS as L } from '@tactical/game-logic';
import { GameRuntime } from './GameRuntime';
import type { CameraPose, HudSnapshot, InputSource } from './types';

const TICK = 1 / DEFAULT_PHYSICS_CONFIG.tickRate;
const R = DEFAULT_PHYSICS_CONFIG.character.radius;

/** Deterministic input source for tests: holds the given keys; optional fixed world yaw. */
class ScriptedInput implements InputSource {
  hold: Partial<MovementInput> = {};
  private jumpOnce = false;
  private look = { dx: 0, dy: 0 };
  pressJump(): void {
    this.jumpOnce = true;
  }
  moveMouse(dx: number, dy: number): void {
    this.look = { dx: this.look.dx + dx, dy: this.look.dy + dy };
  }
  consumeLookDelta() {
    const d = this.look;
    this.look = { dx: 0, dy: 0 };
    return d;
  }
  sampleMovement(yaw: number): MovementInput {
    const jumpPressed = this.jumpOnce;
    this.jumpOnce = false;
    return { ...EMPTY_MOVEMENT_INPUT, yaw, ...this.hold, jumpPressed };
  }
}

/** Yaw that makes "forward" point from `from` towards `to` (forward = (-sin yaw, -cos yaw)). */
const yawTowards = (from: Vec3, to: Vec3) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

let runtime: GameRuntime | null = null;
const setup = async (hud?: (h: HudSnapshot) => void) => {
  const input = new ScriptedInput();
  runtime = await GameRuntime.create({
    mapId: 'training',
    input,
    settings: DEFAULT_USER_SETTINGS,
    ...(hud ? { onHudUpdate: hud } : {}),
  });
  const rt = runtime;
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / TICK); i++) rt.tick();
    return rt.getDebugSnapshot();
  };
  run(0.3); // settle on the ground
  return { rt, input, run };
};

afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

describe('GameRuntime on the training map (real Rapier physics)', () => {
  it('spawns on the ground at the spawn point, on sand', async () => {
    const { rt } = await setup();
    const s = rt.getDebugSnapshot();
    expect(s.grounded).toBe(true);
    expect(Math.abs(s.position.y)).toBeLessThan(0.02);
    expect(s.position.z).toBeCloseTo(L.spawn.z, 1);
    expect(s.surface).toBe('sand');
    expect(s.stance).toBe('standing');
  });

  it('walks forward (-Z) at walk speed, sprints at run speed', async () => {
    const { input, run } = await setup();
    input.hold = { forward: 1 };
    const walk = run(1);
    expect(walk.position.z).toBeLessThan(L.spawn.z - 3.5);
    expect(horizontalLength(walk.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed, 1);
    input.hold = { forward: 1, sprint: true };
    const sprint = run(0.5);
    expect(horizontalLength(sprint.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.runSpeed, 1);
    input.hold = {};
    const stopped = run(0.5);
    expect(horizontalLength(stopped.velocity)).toBe(0);
  });

  it('cannot pass through the perimeter wall', async () => {
    const { input, run } = await setup();
    input.hold = { forward: -1, sprint: true }; // backwards = +Z, towards the south wall
    const s = run(4);
    expect(s.position.z).toBeLessThanOrEqual(L.southWallInnerZ - R + 0.01);
    expect(s.position.z).toBeGreaterThan(L.southWallInnerZ - R - 0.1);
    expect(s.grounded).toBe(true);
  });

  it('jumps to the configured height and lands', async () => {
    const { rt, input } = await setup();
    input.pressJump();
    let apex = 0;
    for (let i = 0; i < 96; i++) {
      rt.tick();
      apex = Math.max(apex, rt.getDebugSnapshot().position.y);
    }
    expect(apex).toBeGreaterThan(DEFAULT_MOVEMENT_CONFIG.jumpHeight * 0.93);
    expect(apex).toBeLessThan(DEFAULT_MOVEMENT_CONFIG.jumpHeight * 1.07);
    expect(rt.getDebugSnapshot().grounded).toBe(true);
  });

  it('climbs the stairs and the ramp onto the 2 m platforms', async () => {
    const { rt, input, run } = await setup();
    for (const start of [L.stairsBottom, L.rampBottom]) {
      rt.teleport(start);
      run(0.2);
      input.hold = { forward: 1, yaw: 0 }; // north
      let top = 0;
      for (let i = 0; i < 64 * 3; i++) {
        rt.tick();
        const s = rt.getDebugSnapshot();
        if (s.grounded) top = Math.max(top, s.position.y);
      }
      expect(top).toBeGreaterThan(L.platformTopY - 0.05);
      input.hold = {};
    }
  });

  it('crouch tunnel: blocked while standing, passable crouched, cannot stand up inside', async () => {
    const { rt, input, run } = await setup();
    rt.teleport(L.tunnelEntrance);
    run(0.2);
    input.hold = { forward: 1, yaw: 0 };
    const blocked = run(2);
    expect(blocked.position.z).toBeGreaterThan(L.tunnelCenter.z + 2 + R - 0.05); // stopped at the roof edge
    input.hold = { forward: 1, yaw: 0, crouch: true };
    const inside = run(1.2);
    expect(inside.stance).toBe('crouching');
    expect(inside.position.z).toBeLessThan(L.tunnelCenter.z + 1);
    expect(inside.eyeHeight).toBeCloseTo(DEFAULT_PHYSICS_CONFIG.character.crouchingEyeHeight, 2);
    input.hold = {}; // release crouch under the roof
    const stillCrouched = run(0.5);
    expect(stillCrouched.stance).toBe('crouching');
    input.hold = { forward: 1, yaw: 0 }; // walk out of the north end (crouch released)
    const out = run(3);
    expect(out.position.z).toBeLessThan(L.tunnelCenter.z - 2 - R);
    expect(out.stance).toBe('standing');
    expect(out.eyeHeight).toBeCloseTo(DEFAULT_PHYSICS_CONFIG.character.standingEyeHeight, 2);
  });

  it('detects the concrete pad and the sand around it', async () => {
    const { rt, input, run } = await setup();
    const yaw = yawTowards(rt.getDebugSnapshot().position, L.concretePadCenter);
    input.hold = { forward: 1, yaw, sprint: true };
    let s = run(0.5);
    expect(s.surface).toBe('sand');
    for (let i = 0; i < 64 * 4 && Math.hypot(s.position.x, s.position.z) > 1; i++) {
      rt.tick();
      s = rt.getDebugSnapshot();
    }
    expect(s.surface).toBe('concrete');
    expect(s.position.y).toBeGreaterThan(0.08); // standing on the 10 cm pad
  });

  it('safety net: falling below killY respawns the player', async () => {
    const { rt, run } = await setup();
    rt.teleport({ x: 30, y: 5, z: 30 }); // outside the ground slab
    const s = run(3);
    expect(s.respawns).toBe(1);
    expect(s.position.z).toBeCloseTo(L.spawn.z, 1);
    expect(s.grounded).toBe(true);
  });

  it('mouse look: sensitivity applies, pitch is clamped, yaw is free', async () => {
    const { rt, input } = await setup();
    input.moveMouse(100, 0);
    rt.update(0);
    const yaw1 = rt.getDebugSnapshot().yaw;
    expect(yaw1).toBeCloseTo(-100 * DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel, 5);
    rt.setSettings({ mouseSensitivity: 2, invertY: false });
    input.moveMouse(100, 0);
    rt.update(0);
    expect(rt.getDebugSnapshot().yaw - yaw1).toBeCloseTo(-200 * DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel, 5);
    input.moveMouse(0, -100000);
    rt.update(0);
    expect(rt.getDebugSnapshot().pitch).toBeCloseTo(degToRad(DEFAULT_MOUSE_CONFIG.pitchLimitDeg), 5);
    rt.setSettings({ mouseSensitivity: 999, invertY: false }); // invalid → default
    input.moveMouse(10, 0);
    const before = rt.getDebugSnapshot().yaw;
    rt.update(0);
    expect(rt.getDebugSnapshot().yaw - before).toBeCloseTo(-10 * DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel, 5);
  });

  it('frame-rate independent: 1 s of frames runs 64 ticks at 30, 60 and 144 FPS', async () => {
    for (const fps of [30, 60, 144]) {
      const { rt } = await setup();
      const start = rt.getDebugSnapshot().tick;
      for (let i = 0; i < fps; i++) rt.update(1 / fps);
      expect(Math.abs(rt.getDebugSnapshot().tick - start - 64)).toBeLessThanOrEqual(1);
      rt.dispose();
    }
  });

  it('camera pose is at eye height above the feet', async () => {
    const { rt } = await setup();
    rt.update(TICK * 0.5);
    const pose: CameraPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    rt.getCameraPose(pose);
    const feet = rt.getDebugSnapshot().position;
    expect(pose.y - feet.y).toBeCloseTo(DEFAULT_PHYSICS_CONFIG.character.standingEyeHeight, 2);
  });

  it('reports HUD snapshots at about 10 Hz', async () => {
    const snapshots: HudSnapshot[] = [];
    const { rt } = await setup((h) => snapshots.push(h));
    for (let i = 0; i < 60; i++) rt.update(1 / 60);
    expect(snapshots.length).toBeGreaterThanOrEqual(9);
    expect(snapshots.length).toBeLessThanOrEqual(11);
    expect(snapshots.at(-1)?.grounded).toBe(true);
  });

  it('dispose is idempotent and makes update a no-op', async () => {
    const { rt } = await setup();
    rt.dispose();
    rt.dispose();
    expect(() => rt.update(0.016)).not.toThrow();
    expect(rt.isDisposed).toBe(true);
    runtime = null;
  });
});

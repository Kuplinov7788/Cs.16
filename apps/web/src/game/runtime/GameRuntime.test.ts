import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_USER_SETTINGS,
  EMPTY_MOVEMENT_INPUT,
  EMPTY_WEAPON_INPUT,
  WEAPONS,
  degToRad,
  horizontalLength,
  type MovementInput,
  type Vec3,
  type WeaponInput,
} from '@tactical/shared';
import { TRAINING_GROUND_LANDMARKS as L, damageAtDistance, getMapDefinition } from '@tactical/game-logic';
import { GameRuntime, type GameRuntimeOptions } from './GameRuntime';
import type { CameraPose, HudSnapshot, InputSource, TargetHitEvent } from './types';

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
  /** Held weapon buttons (e.g. `{ attack: true }`) and one-tick edges queued with `tap`. */
  weaponHold: Partial<WeaponInput> = {};
  private weaponOnce: Partial<WeaponInput> = {};
  tap(edge: Partial<WeaponInput>): void {
    this.weaponOnce = { ...this.weaponOnce, ...edge };
  }
  sampleWeapon(): WeaponInput {
    const once = this.weaponOnce;
    this.weaponOnce = {};
    return { ...EMPTY_WEAPON_INPUT, ...this.weaponHold, ...once };
  }
}

/** Yaw that makes "forward" point from `from` towards `to` (forward = (-sin yaw, -cos yaw)). */
const yawTowards = (from: Vec3, to: Vec3) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

let runtime: GameRuntime | null = null;
const setup = async (hud?: (h: HudSnapshot) => void, extra: Partial<GameRuntimeOptions> = {}) => {
  const input = new ScriptedInput();
  runtime = await GameRuntime.create({
    mapId: 'training',
    input,
    settings: DEFAULT_USER_SETTINGS,
    ...(hud ? { onHudUpdate: hud } : {}),
    ...extra,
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
    // The spawn weapon (rifle) slows the player down (moveSpeedMultiplier).
    const scale = WEAPONS.lochin_ar7.moveSpeedMultiplier;
    expect(walk.speedScale).toBe(scale);
    expect(walk.position.z).toBeLessThan(L.spawn.z - 3.2);
    expect(horizontalLength(walk.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.walkSpeed * scale, 1);
    input.hold = { forward: 1, sprint: true };
    const sprint = run(0.5);
    expect(horizontalLength(sprint.velocity)).toBeCloseTo(DEFAULT_MOVEMENT_CONFIG.runSpeed * scale, 1);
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

describe('GameRuntime weapons (TASK 006, real Rapier physics)', () => {
  const RIFLE = WEAPONS.lochin_ar7;
  const target = (id: string) => getMapDefinition('training').targets!.find((t) => t.id === id)!;

  it('a shot fired right after spawning hits the target straight ahead', async () => {
    const events: TargetHitEvent[] = [];
    let hud: HudSnapshot | null = null;
    const { rt, input, run } = await setup((h) => (hud = h), { onTargetHit: (e) => events.push(e) });
    input.tap({ attackPressed: true });
    const s = run(TICK);
    expect(s.shotsFired).toBe(1);
    expect(s.targetHits).toEqual({ [L.targetAhead.id]: 1 });
    expect(s.weapon).toMatchObject({ id: 'lochin_ar7', slot: 1, magazine: 29, reserve: 90 });
    expect(events).toHaveLength(1);
    const distance = L.spawn.z - (L.targetAhead.position.z + 0.15); // front face of the 0.3 m deep target
    expect(events[0]!.distance).toBeCloseTo(distance, 2);
    expect(events[0]!.damage).toBe(damageAtDistance(RIFLE.damage, RIFLE.falloffPer10m, distance));
    expect(rt.targetHitAge(L.targetAhead.id)).toBeLessThan(0.05);
    expect(rt.targetHitAge('target-far')).toBe(Number.POSITIVE_INFINITY);
    run(0.2); // let a HUD update happen
    rt.update(0.2);
    expect(hud).toMatchObject({ weaponName: RIFLE.name, magazine: 29, lastHitDamage: events[0]!.damage });
  });

  it('shots go where the player looks: turning towards another target hits that one', async () => {
    const { rt, input, run } = await setup();
    const eye = { x: L.spawn.x, y: 0, z: L.spawn.z };
    const near = target('target-near');
    const yaw = yawTowards(eye, near.position);
    // Mouse: yaw decreases by dx · base · sensitivity (mouse right turns right).
    input.moveMouse(-yaw / (DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel * DEFAULT_USER_SETTINGS.mouseSensitivity), 0);
    rt.update(0); // apply the look delta
    input.tap({ attackPressed: true });
    expect(run(TICK).targetHits).toEqual({ 'target-near': 1 });
  });

  it('holding fire shoots 600 rpm; recoil lifts the view and recovers after release', async () => {
    const { rt, input, run } = await setup();
    input.weaponHold = { attack: true };
    const spraying = run(1);
    expect(spraying.shotsFired).toBe(10);
    expect(spraying.weapon?.magazine).toBe(20);
    expect(spraying.recoilPitch).toBeGreaterThan(0);
    const pose = rt.getCameraPose({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
    expect(pose.pitch).toBeCloseTo(spraying.pitch + spraying.recoilPitch, 9);
    expect(spraying.impacts).toBeGreaterThanOrEqual(1);
    input.weaponHold = {};
    expect(run(1).recoilPitch).toBe(0);
  });

  it('reload refills from the reserve; slot 2 draws the pistol with its own ammo and speed', async () => {
    const { input, run } = await setup();
    input.weaponHold = { attack: true };
    run(0.45);
    input.weaponHold = {};
    expect(run(0.1).weapon?.magazine).toBe(25);
    input.tap({ reloadPressed: true });
    expect(run(TICK).weapon?.reloading).toBe(true);
    const reloaded = run(RIFLE.reloadSeconds);
    expect(reloaded.weapon).toMatchObject({ magazine: 30, reserve: 85, reloading: false });
    input.tap({ selectSlot: 2 });
    const pistol = run(TICK);
    expect(pistol.weapon).toMatchObject({ id: 'qalqon_p9', slot: 2, magazine: 13, deploying: true });
    expect(pistol.speedScale).toBe(WEAPONS.qalqon_p9.moveSpeedMultiplier);
    input.tap({ lastWeaponPressed: true });
    expect(run(TICK).weapon).toMatchObject({ id: 'lochin_ar7', magazine: 30 });
  });

  it('players cannot walk through a target (player clip)', async () => {
    const { rt, input, run } = await setup();
    const t = L.targetAhead.position;
    rt.teleport({ x: t.x, y: 0, z: t.z + 3 });
    input.hold = { forward: 1 };
    const s = run(2);
    expect(s.position.z).toBeGreaterThan(t.z + 0.15 + R - 0.05);
  });

  it('respawning restores the loadout', async () => {
    const { rt, input, run } = await setup();
    input.weaponHold = { attack: true };
    run(0.5);
    input.weaponHold = {};
    rt.respawn();
    expect(run(TICK).weapon).toMatchObject({ id: 'lochin_ar7', magazine: 30, reserve: 90 });
  });
});

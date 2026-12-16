import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_TARGET_CONFIG,
  DEFAULT_RENDER_CONFIG,
  DEFAULT_USER_SETTINGS,
  EMPTY_MOVEMENT_INPUT,
  ROUNDS_BOMB,
  TARGET_ROUNDS_RULES,
  EMPTY_WEAPON_INPUT,
  WEAPONS,
  degToRad,
  horizontalLength,
  type HitZone,
  type MovementInput,
  type Vec3,
  type WeaponInput,
} from '@tactical/shared';
import {
  TRAINING_GROUND_LANDMARKS as L,
  applyDamage,
  createHealthState,
  damageAtDistance,
  getMapDefinition,
} from '@tactical/game-logic';
import { GameRuntime, type GameRuntimeOptions } from './GameRuntime';
import { LOCAL_PLAYER_ID, createBombPose, createViewmodelState, type CameraPose, type HudSnapshot, type InputSource, type KillEvent, type TargetHitEvent } from './types';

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

/** Turns the view (through the mouse, like a player) so the crosshair is on `point`. */
const aimAt = (rt: GameRuntime, input: ScriptedInput, point: Vec3) => {
  const s = rt.getDebugSnapshot();
  const eye = { x: s.position.x, y: s.position.y + s.eyeHeight, z: s.position.z };
  const yaw = yawTowards(eye, point);
  const pitch = Math.atan2(point.y - eye.y, Math.hypot(point.x - eye.x, point.z - eye.z));
  const k = DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel * DEFAULT_USER_SETTINGS.mouseSensitivity;
  input.moveMouse(-(yaw - s.yaw) / k, -(pitch - s.pitch) / k);
  rt.update(0); // apply the look delta without advancing time
};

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
    rt.setSettings({ ...DEFAULT_USER_SETTINGS, mouseSensitivity: 2 });
    input.moveMouse(100, 0);
    rt.update(0);
    expect(rt.getDebugSnapshot().yaw - yaw1).toBeCloseTo(-200 * DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel, 5);
    input.moveMouse(0, -100000);
    rt.update(0);
    expect(rt.getDebugSnapshot().pitch).toBeCloseTo(degToRad(DEFAULT_MOUSE_CONFIG.pitchLimitDeg), 5);
    rt.setSettings({ ...DEFAULT_USER_SETTINGS, mouseSensitivity: 999 }); // invalid → default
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
    const pose: CameraPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 };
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

const RIFLE = WEAPONS.lochin_ar7;
/** The largest hitbox of a zone (the head zone also has a small neck box). */
const mainBox = (zone: HitZone) =>
  DEFAULT_TARGET_CONFIG.hitboxes
    .filter((b) => b.zone === zone)
    .reduce((a, b) => (b.halfExtents.x * b.halfExtents.y * b.halfExtents.z > a.halfExtents.x * a.halfExtents.y * a.halfExtents.z ? b : a));
const HEAD = mainBox('head');
const target = (id: string) => getMapDefinition('training').targets!.find((t) => t.id === id)!;
/** World point at the centre of a training target's zone hitbox (targets face the spawn, yaw π). */
const zoneCenter = (id: string, zone: HitZone): Vec3 => {
  const t = target(id);
  const box = mainBox(zone);
  return { x: t.position.x, y: t.position.y + box.center.y, z: t.position.z };
};

describe('GameRuntime weapons (TASK 006, real Rapier physics)', () => {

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
    // Eye height (1.62 m) is head height: the front face of the head hitbox.
    const distance = L.spawn.z - (L.targetAhead.position.z + HEAD.halfExtents.z);
    expect(events[0]!.distance).toBeCloseTo(distance, 2);
    expect(events[0]!.zone).toBe('head');
    expect(rt.targetHitAge(L.targetAhead.id)).toBeLessThan(0.05);
    expect(rt.targetHitAge('target-far')).toBe(Number.POSITIVE_INFINITY);
    run(0.2); // let a HUD update happen
    rt.update(0.2);
    expect(hud).toMatchObject({ weaponName: RIFLE.name, magazine: 29, lastHitDamage: events[0]!.damage, lastHitZone: 'head' });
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
    const pose = rt.getCameraPose({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 });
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

describe('GameRuntime combat: zones, armor, death, respawn (TASK 007, real Rapier physics)', () => {
  const C = DEFAULT_COMBAT_CONFIG;
  const rifleDamage = (zone: HitZone, distance: number) =>
    damageAtDistance(RIFLE.damage, RIFLE.falloffPer10m, distance) * C.zoneMultipliers[zone];
  /** Fires one shot, then waits until the recoil has fully recovered. */
  const shoot = (input: ScriptedInput, run: (s: number) => ReturnType<GameRuntime['getDebugSnapshot']>) => {
    input.tap({ attackPressed: true });
    const s = run(TICK);
    run(0.4);
    return s;
  };

  it('the helmet saves the target ahead from the first headshot; armor absorbs part of it', async () => {
    const events: TargetHitEvent[] = [];
    let hud: HudSnapshot | null = null;
    const { rt, input, run } = await setup((h) => (hud = h), { onTargetHit: (e) => events.push(e) });
    const id = L.targetAhead.id; // armor 100 + helmet
    const s = shoot(input, run);
    const expected = applyDamage(
      createHealthState(C, 100, true),
      { damage: rifleDamage('head', events[0]!.distance), zone: 'head', armorPenetration: RIFLE.armorPenetration },
      C,
    );
    expect(events[0]).toMatchObject({
      targetId: id,
      zone: 'head',
      damage: expected.healthDamage,
      armorDamage: expected.armorDamage,
      killed: false,
      health: expected.state.health,
      armor: expected.state.armor,
    });
    expect(expected.state.health).toBeGreaterThan(0);
    expect(expected.state.armor).toBeLessThan(100);
    expect(s.targets[id]).toEqual({ health: expected.state.health, armor: expected.state.armor, alive: true });
    expect(s.lastHitZone).toBe('head');
    rt.update(0.2);
    expect(hud).toMatchObject({ lastTargetId: id, lastTargetHealth: expected.state.health, lastTargetArmor: expected.state.armor });
  });

  it('the second headshot kills: kill event, bullets pass through the body, it stands up after respawnSeconds', async () => {
    const kills: KillEvent[] = [];
    const { rt, input, run } = await setup(undefined, { onKill: (e) => kills.push(e) });
    const id = L.targetAhead.id;
    shoot(input, run);
    const dead = shoot(input, run);
    expect(dead.targets[id]).toMatchObject({ health: 0, alive: false });
    expect(dead.kills).toBe(1);
    expect(kills).toEqual([
      {
        seq: 1,
        killerId: 'player',
        victimId: id,
        weaponId: 'lochin_ar7',
        weaponName: RIFLE.name,
        headshot: true,
        tick: expect.any(Number),
      },
    ]);
    expect(rt.targetDeathAge(id)).toBeGreaterThan(0.3);
    expect(rt.targetDeathAge('target-near')).toBeNull();

    // A bullet through the dead target hits the wall behind it, not the target.
    const before = rt.getDebugSnapshot();
    const through = shoot(input, run);
    expect(through.targetHits[id]).toBe(2);
    expect(through.impacts).toBe(before.impacts + 1);
    expect(through.shotsFired).toBe(before.shotsFired + 1);

    // Wait for the tick right before the respawn: the body is still down.
    expect(rt.targetRespawnIn(id)).toBeGreaterThan(0);
    for (let guard = 0; (rt.targetRespawnIn(id) ?? 0) > 0 && guard < 1000; guard++) rt.tick();
    expect(rt.getDebugSnapshot().targets[id]?.alive).toBe(false);
    expect(rt.targetRespawnIn(id)).toBe(0);

    // A bullet fired on the respawn tick itself already hits: respawn runs before the physics step.
    input.tap({ attackPressed: true });
    rt.tick();
    const s = rt.getDebugSnapshot();
    expect(Math.abs((s.tick - 1 - kills[0]!.tick) * TICK - DEFAULT_TARGET_CONFIG.respawnSeconds)).toBeLessThanOrEqual(TICK);
    expect(s.targetHits[id]).toBe(3);
    expect(s.targets[id]?.alive).toBe(true);
    expect(s.targets[id]!.health).toBeLessThan(100); // respawned with full health, then hit
    expect(rt.targetDeathAge(id)).toBeNull();
    expect(rt.targetRespawnIn(id)).toBeNull();
  });

  it('one rifle headshot kills the unarmored near target', async () => {
    const kills: KillEvent[] = [];
    const { rt, input, run } = await setup(undefined, { onKill: (e) => kills.push(e) });
    aimAt(rt, input, zoneCenter('target-near', 'head'));
    const s = shoot(input, run);
    expect(s.targets['target-near']).toMatchObject({ health: 0, alive: false });
    expect(kills.map((k) => [k.victimId, k.headshot])).toEqual([['target-near', true]]);
    expect(s.targets[L.targetAhead.id]?.alive).toBe(true);
  });

  it("kill events and the debug config come from the runtime's own weapon set, not the global table (BR-024)", async () => {
    const kills: KillEvent[] = [];
    const weapons = { ...WEAPONS, lochin_ar7: { ...RIFLE, name: 'Sinov AR', magazineSize: 25 } };
    const { rt, input, run } = await setup(undefined, { onKill: (e) => kills.push(e), weapons });
    aimAt(rt, input, zoneCenter('target-near', 'head'));
    shoot(input, run);
    expect(kills.map((k) => k.weaponName)).toEqual(['Sinov AR']);
    const config = rt.getDebugConfig();
    expect(config.loadout[0]).toMatchObject({ id: 'lochin_ar7', name: 'Sinov AR', kind: 'firearm', magazineSize: 25, reserveAmmo: RIFLE.reserveAmmo, reloadSeconds: RIFLE.reloadSeconds });
    expect(config.targetRespawnSeconds).toBe(DEFAULT_TARGET_CONFIG.respawnSeconds);
  });

  it('aiming lower hits chest, stomach and legs; armor protects the torso but not the legs', async () => {
    const events: TargetHitEvent[] = [];
    const { rt, input, run } = await setup(undefined, { onTargetHit: (e) => events.push(e) });
    const id = 'target-far'; // armor 100, no helmet
    // From the spawn the 1.2 m cover wall hides the lower body; step up close to it.
    rt.teleport({ x: 0, y: 0, z: -7 });
    run(0.3);
    let expected = createHealthState(C, 100, false);
    for (const zone of ['chest', 'stomach', 'legs'] as const) {
      aimAt(rt, input, zoneCenter(id, zone));
      const count = events.length;
      shoot(input, run);
      expect(events.length, zone).toBe(count + 1);
      const e = events.at(-1)!;
      expect(e.zone).toBe(zone);
      const r = applyDamage(expected, { damage: rifleDamage(zone, e.distance), zone, armorPenetration: RIFLE.armorPenetration }, C);
      expect(e).toMatchObject({ damage: r.healthDamage, armorDamage: r.armorDamage, health: r.state.health, armor: r.state.armor });
      expected = r.state;
    }
    expect(events.map((e) => e.armorDamage > 0)).toEqual([true, true, false]);
    expect(rt.getDebugSnapshot().targets[id]).toEqual({ health: expected.health, armor: expected.armor, alive: true });
  });
});

describe('GameRuntime: scope, sniper rifle, knife, viewmodel (TASK 008, real Rapier physics)', () => {
  const SNIPER = WEAPONS.burgut_sr1;
  const KNIFE = WEAPONS.tig_knife;
  const pose = (rt: GameRuntime) => rt.getCameraPose({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 });
  const sniperSettings = { ...DEFAULT_USER_SETTINGS, trainingPrimary: 'burgut_sr1' as const };

  it('the training loadout follows the primary setting at once; the knife is in slot 3', async () => {
    const { rt, run } = await setup();
    expect(rt.getDebugConfig().loadout.map((w) => [w.id, w.slot, w.kind])).toEqual([
      ['lochin_ar7', 1, 'firearm'],
      ['qalqon_p9', 2, 'firearm'],
      ['tig_knife', 3, 'melee'],
      ['guldurak_he', 4, 'grenade'],
      ['chaqin_fb', 4, 'grenade'],
      ['tuman_sg', 4, 'grenade'],
    ]);
    rt.setSettings(sniperSettings);
    expect(run(TICK).weapon).toMatchObject({ id: 'burgut_sr1', slot: 1, magazine: SNIPER.magazineSize });
    expect(rt.getDebugConfig().loadout[0]).toMatchObject({ id: 'burgut_sr1', scopeFovs: [40, 15] });
    rt.setSettings({ ...sniperSettings, mouseSensitivity: 2 }); // same primary: weapons are kept
    expect(run(TICK).weapon?.id).toBe('burgut_sr1');
    // A fixed loadout ignores the setting.
    rt.dispose();
    const fixed = await setup(undefined, { loadout: ['lochin_ar7'] });
    fixed.rt.setSettings(sniperSettings);
    expect(fixed.run(TICK).weapon?.id).toBe('lochin_ar7');
  });

  it('the right button zooms the camera; mouse sensitivity follows the zoom; the HUD is told at once', async () => {
    const huds: HudSnapshot[] = [];
    const { rt, input, run } = await setup((h) => huds.push(h), { settings: sniperSettings });
    expect(pose(rt).fov).toBe(DEFAULT_RENDER_CONFIG.baseFovDeg);
    huds.length = 0;
    input.tap({ attack2Pressed: true });
    const s = run(TICK);
    expect(s.weapon?.zoomLevel).toBe(1);
    expect(pose(rt).fov).toBe(40);
    expect(s.fov).toBe(40);
    expect(huds.at(-1)).toMatchObject({ scoped: true }); // pushed by the tick, not by the 10 Hz timer
    const before = rt.getDebugSnapshot().yaw;
    input.moveMouse(100, 0);
    rt.update(0);
    const ratio = Math.tan(degToRad(40) / 2) / Math.tan(degToRad(DEFAULT_RENDER_CONFIG.baseFovDeg) / 2);
    expect(rt.getDebugSnapshot().yaw - before).toBeCloseTo(-100 * DEFAULT_MOUSE_CONFIG.baseRadiansPerPixel * ratio, 6);
    expect(rt.getDebugSnapshot().speedScale).toBeCloseTo(SNIPER.moveSpeedMultiplier * SNIPER.scope.scopedSpeedMultiplier);
    input.tap({ attack2Pressed: true });
    expect(run(TICK).fov).toBe(15);
    input.tap({ attack2Pressed: true });
    expect(run(TICK).fov).toBe(DEFAULT_RENDER_CONFIG.baseFovDeg);
    expect(huds.at(-1)).toMatchObject({ scoped: false });
  });

  it('a scoped sniper headshot kills the helmeted target; the scope comes back after the bolt', async () => {
    const kills: KillEvent[] = [];
    const { rt, input, run } = await setup(undefined, { settings: sniperSettings, onKill: (e) => kills.push(e) });
    aimAt(rt, input, zoneCenter('target-mid', 'head'));
    input.tap({ attack2Pressed: true });
    run(TICK);
    input.tap({ attackPressed: true });
    const fired = run(TICK);
    expect(fired.targets['target-mid']).toMatchObject({ health: 0, alive: false });
    expect(kills.map((k) => [k.victimId, k.weaponName, k.headshot])).toEqual([['target-mid', SNIPER.name, true]]);
    expect(fired.weapon?.zoomLevel).toBe(0);
    expect(run(SNIPER.fireIntervalSeconds).weapon?.zoomLevel).toBe(1);
  });

  it('knife: a slash within reach hurts the target with fixed damage and leaves no mark; out of reach it misses', async () => {
    const events: TargetHitEvent[] = [];
    const { rt, input, run } = await setup(undefined, { onTargetHit: (e) => events.push(e) });
    const t = target('target-near').position;
    rt.teleport({ x: t.x, y: 0, z: t.z + 1 });
    input.tap({ selectSlot: 3 });
    run(KNIFE.deploySeconds + 0.1);
    aimAt(rt, input, zoneCenter('target-near', 'chest'));
    const impacts = rt.getDebugSnapshot().impacts;
    input.tap({ attackPressed: true });
    const s = run(TICK);
    expect(s.weapon).toMatchObject({ id: 'tig_knife', slot: 3 });
    expect(s.strikes).toBe(1);
    expect(s.shotsFired).toBe(0);
    expect(events.map((e) => [e.zone, e.damage])).toEqual([['chest', KNIFE.light.damage]]); // no armor on this target
    expect(s.impacts).toBe(impacts);

    run(1);
    input.tap({ attack2Pressed: true });
    run(TICK);
    expect(events.at(-1)?.damage).toBe(Math.min(KNIFE.heavy.damage, 100 - KNIFE.light.damage));

    rt.teleport({ x: t.x, y: 0, z: t.z + 2.6 });
    run(1.2);
    aimAt(rt, input, zoneCenter('target-near', 'head'));
    const count = events.length;
    input.tap({ attackPressed: true });
    expect(run(TICK).strikes).toBe(3);
    expect(events).toHaveLength(count);
  });

  it('viewmodel state: model category, draw progress, attack age, reload, scope', async () => {
    const { rt, input, run } = await setup(undefined, { settings: sniperSettings });
    const vm = createViewmodelState();
    rt.getViewmodelState(vm);
    expect(vm).toMatchObject({ weaponId: 'burgut_sr1', category: 'sniper', deploy: 1, reload: null, scoped: false });
    expect(vm.attackAge).toBe(Number.POSITIVE_INFINITY);
    input.tap({ attackPressed: true });
    run(TICK);
    rt.getViewmodelState(vm);
    expect(vm.attackAge).toBeLessThan(0.05);
    input.tap({ selectSlot: 3 });
    run(KNIFE.deploySeconds / 2);
    rt.getViewmodelState(vm);
    expect(vm.category).toBe('knife');
    expect(vm.deploy).toBeGreaterThan(0.3);
    expect(vm.deploy).toBeLessThan(0.7);
    input.tap({ selectSlot: 1 });
    run(SNIPER.deploySeconds + 0.1);
    input.tap({ reloadPressed: true });
    run(SNIPER.reloadSeconds / 2);
    rt.getViewmodelState(vm);
    expect(vm.reload).toBeGreaterThan(0.4);
    expect(vm.reload).toBeLessThan(0.6);
    input.hold = { forward: 1 };
    const walked = rt.getViewmodelState(vm).walkDistance;
    run(0.5);
    expect(rt.getViewmodelState(vm).walkDistance).toBeGreaterThan(walked + 0.5);
    expect(vm.speedRatio).toBeGreaterThan(0.3);
  });
});

describe('GameRuntime: grenades (TASK 009, real Rapier physics)', () => {
  const HE = WEAPONS.guldurak_he;
  const FLASH = WEAPONS.chaqin_fb;
  const SMOKE = WEAPONS.tuman_sg;
  /** Draws slot 4 and, if needed, presses 4 until `id` is in the hand. */
  const holdGrenade = (rt: GameRuntime, input: ScriptedInput, run: (s: number) => ReturnType<GameRuntime['getDebugSnapshot']>, id: string) => {
    for (let i = 0; i < 4 && rt.getDebugSnapshot().weapon?.id !== id; i++) {
      input.tap({ selectSlot: 4 });
      run(TICK);
    }
    expect(rt.getDebugSnapshot().weapon?.id).toBe(id);
    run(HE.deploySeconds + 0.05);
  };
  /** Click (overhand) or right click (lob): pin and release within one tick. */
  const throwIt = (input: ScriptedInput, lob = false) => input.tap(lob ? { attack2Pressed: true } : { attackPressed: true });

  it('slot 4: the HUD shows the grenade count; a click throws it; it goes off after the fuse and comes back (training)', async () => {
    let hud: HudSnapshot | null = null;
    const { rt, input, run } = await setup((h) => (hud = h));
    holdGrenade(rt, input, run, 'guldurak_he');
    rt.update(0.2);
    expect(hud).toMatchObject({ weaponName: HE.name, grenadeCount: 1, usesAmmo: false });
    throwIt(input);
    let s = run(TICK);
    expect(s).toMatchObject({ grenadesThrown: 1, grenadesInFlight: 1 });
    expect(s.grenades.guldurak_he).toBe(0);
    const seen: number[] = [];
    rt.forEachGrenade((seq, effect, x, y, z) => seen.push(seq, Number(effect === 'explosive'), Number(Number.isFinite(x + y + z))));
    expect(seen).toEqual([1, 1, 1]);
    s = run((HE.detonation.kind === 'timer' ? HE.detonation.seconds : 0) + 0.05);
    expect(s.grenadesInFlight).toBe(0);
    expect(s.detonations.explosive).toBe(1);
    expect(s.grenades.guldurak_he).toBe(1); // refilled
    expect(rt.getDetonations().events.map((e) => e.effect)).toEqual(['explosive']);
  });

  it('an explosion hurts a target in range with a clear line, but not through the cover wall (D-033)', async () => {
    const events: TargetHitEvent[] = [];
    const { rt, input, run } = await setup(undefined, { onTargetHit: (e) => events.push(e) });
    const t = target('target-near').position; // no armor
    const fuse = HE.detonation.kind === 'timer' ? HE.detonation.seconds : 0;
    // South of the 1.2 m cover wall (z −10): the wall is between the blast on the ground and the chest.
    rt.teleport({ x: t.x, y: 0, z: -9.4 });
    run(0.3);
    holdGrenade(rt, input, run, 'guldurak_he');
    aimAt(rt, input, { x: t.x, y: 0, z: -9.1 }); // at the feet: the grenade lands here
    throwIt(input, true);
    run(fuse + 0.1);
    expect(rt.getDebugSnapshot().detonations.explosive).toBe(1);
    expect(events).toHaveLength(0);

    // North of the wall, 2 m from the target: a clear line.
    rt.teleport({ x: t.x, y: 0, z: -12 });
    run(0.3);
    aimAt(rt, input, { x: t.x, y: 0, z: -11.7 });
    holdGrenade(rt, input, run, 'guldurak_he');
    throwIt(input, true);
    run(fuse + 0.1);
    expect(rt.getDebugSnapshot().detonations.explosive).toBe(2);
    expect(events).toHaveLength(1);
    expect(events[0]!.zone).toBe('chest');
    expect(events[0]!.damage).toBeGreaterThan(20);
    expect(events[0]!.damage).toBeLessThanOrEqual(HE.explosion.damage);
  });

  it('a flash blinds the player who looks at it for long; looking away only briefly', async () => {
    const { rt, input, run } = await setup();
    const fuse = FLASH.detonation.kind === 'timer' ? FLASH.detonation.seconds : 0;
    holdGrenade(rt, input, run, 'chaqin_fb');
    const feet = rt.getDebugSnapshot().position;
    const landing = { x: feet.x, y: 0, z: feet.z - 3 };
    aimAt(rt, input, landing);
    throwIt(input, true);
    run(fuse + 0.05);
    expect(rt.getDebugSnapshot().detonations.flash).toBe(1);
    expect(rt.getFlashAmount()).toBe(1);
    run(1);
    expect(rt.getFlashAmount()).toBe(1); // still fully white a second later
    run(FLASH.flash.maxBlindSeconds);
    expect(rt.getFlashAmount()).toBe(0);

    aimAt(rt, input, landing);
    throwIt(input, true);
    run(0.3);
    aimAt(rt, input, { x: feet.x, y: 1.6, z: feet.z + 10 }); // turn around before it goes off
    run(fuse);
    expect(rt.getDebugSnapshot().detonations.flash).toBe(2);
    expect(rt.getFlashAmount()).toBeGreaterThan(0);
    run(1);
    expect(rt.getFlashAmount()).toBe(0); // a glance from behind wears off quickly
  });

  it('a wall between the flash and the eyes protects completely (D-033)', async () => {
    const { rt, input, run } = await setup();
    const fuse = FLASH.detonation.kind === 'timer' ? FLASH.detonation.seconds : 0;
    rt.teleport({ x: 2.5, y: 0, z: -11 }); // north of the 1.2 m cover wall (z −10)
    run(0.3);
    holdGrenade(rt, input, run, 'chaqin_fb');
    aimAt(rt, input, { x: 2.5, y: 0, z: -10.7 });
    throwIt(input, true); // lands at the feet
    run(0.4);
    rt.teleport({ x: 2.5, y: 0, z: -8.6 }); // step behind the wall before it goes off
    run(0.1);
    aimAt(rt, input, { x: 2.5, y: 0.2, z: -11 }); // still looking towards it
    run(fuse);
    expect(rt.getDebugSnapshot().detonations.flash).toBe(1);
    expect(rt.getFlashAmount()).toBe(0);
  });

  it('a smoke grenade goes off once it stops and makes a cloud that grows and disappears', async () => {
    const { rt, input, run } = await setup();
    holdGrenade(rt, input, run, 'tuman_sg');
    const feet = rt.getDebugSnapshot().position;
    aimAt(rt, input, { x: feet.x, y: 0, z: feet.z - 4 });
    throwIt(input, true);
    const det = SMOKE.detonation;
    let s = run(TICK);
    for (let i = 0; i < 64 * 7 && s.smokes === 0; i++) s = run(TICK);
    expect(s.smokes).toBe(1);
    expect(s.detonations.smoke).toBe(1);
    const age = s.tick;
    expect(det.kind === 'rest' && age).toBeTruthy();
    run(SMOKE.smoke.growSeconds + 0.1);
    const radii: number[] = [];
    rt.forEachSmoke((_seq, _point, radius) => radii.push(radius));
    expect(radii).toEqual([SMOKE.smoke.radius]);
    s = run(SMOKE.smoke.durationSeconds);
    expect(s.smokes).toBe(0);
  });

  it('the viewmodel shows the grenade and the throw; refill can be turned off', async () => {
    const { rt, input, run } = await setup(undefined, { refillGrenades: false });
    holdGrenade(rt, input, run, 'guldurak_he');
    const vm = createViewmodelState();
    expect(rt.getViewmodelState(vm).category).toBe('grenade');
    throwIt(input, true);
    run(TICK);
    rt.getViewmodelState(vm);
    expect(vm.attackAge).toBeLessThan(0.05);
    expect(vm.heavyAttack).toBe(true); // lob
    const s = run((HE.detonation.kind === 'timer' ? HE.detonation.seconds : 0) + 0.2);
    expect(s.grenades.guldurak_he).toBe(0);
    expect(s.weapon?.id).toBe('chaqin_fb'); // the next type was drawn
  });
});

describe('GameRuntime: rounds against the targets (TASK 010, D-034)', () => {
  const rules = (r: Partial<typeof TARGET_ROUNDS_RULES>) => ({ ...TARGET_ROUNDS_RULES, ...r });
  /** Past the cover wall, in front of the targets: every head in clear view. */
  const RANGE = { x: 0, y: 0, z: -8 };
  /** Shoots every target in the head (one aimed shot at a time, recoil settled) until all are down. */
  const killAll = (rt: GameRuntime, input: ScriptedInput, run: (s: number) => ReturnType<GameRuntime['getDebugSnapshot']>) => {
    for (const [id, head] of Object.entries(rt.getDebugConfig().targetHeads)) {
      for (let i = 0; i < 4 && rt.getDebugSnapshot().targets[id]?.alive; i++) {
        aimAt(rt, input, head);
        input.tap({ attackPressed: true });
        run(0.6);
      }
    }
    return rt.getDebugSnapshot();
  };

  it('free practice has no match: no round panel, targets stand up again', async () => {
    let hud: HudSnapshot | null = null;
    const { rt } = await setup((h) => (hud = h));
    rt.update(0.2);
    expect(rt.mode).toBe('training');
    expect(rt.getDebugSnapshot().match).toBeNull();
    expect(rt.getDebugConfig()).toMatchObject({ mode: 'training', rules: null });
    expect(hud!.round).toBeNull();
  });

  it('the freeze time holds the player still and holds fire (looking still works), then the round goes live', async () => {
    const huds: HudSnapshot[] = [];
    const r = rules({ freezeSeconds: 1 });
    const { rt, input, run } = await setup((h) => huds.push(h), { mode: 'rounds', rules: r });
    expect(rt.getDebugSnapshot().match).toMatchObject({ phase: 'freeze', round: 1, score: [0, 0], playerTeam: 'attack' });
    const start = rt.getDebugSnapshot();
    input.hold = { forward: 1 };
    input.pressJump();
    input.tap({ attackPressed: true });
    aimAt(rt, input, { x: 5, y: 1.6, z: 0 });
    let s = run(0.4);
    expect(horizontalLength({ x: s.position.x - start.position.x, y: 0, z: s.position.z - start.position.z })).toBeLessThan(0.01);
    expect(s.position.y).toBeLessThan(0.02);
    expect(s.shotsFired).toBe(0);
    expect(s.yaw).not.toBeCloseTo(start.yaw, 2);
    expect(huds.at(-1)?.round ?? null).toBeNull(); // the 10 Hz HUD only runs through update(); phase changes push at once
    s = run(r.freezeSeconds - 0.3 + TICK);
    expect(s.match).toMatchObject({ phase: 'live', round: 1 });
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'live', secondsLeft: r.roundSeconds, playerScore: 0, enemyScore: 0 });
    const moved = run(0.5);
    expect(moved.position.z).toBeLessThan(start.position.z - 1); // walking again
  });

  it('downing every target wins the round; the dead stay down; the next round puts everyone back', async () => {
    const huds: HudSnapshot[] = [];
    const r = rules({ freezeSeconds: 0.2, roundSeconds: 60, roundEndSeconds: 4 });
    const { rt, input, run } = await setup((h) => huds.push(h), { mode: 'rounds', rules: r });
    run(r.freezeSeconds);
    rt.teleport(RANGE);
    run(0.3);
    let s = killAll(rt, input, run);
    expect(Object.values(s.targets).every((t) => !t.alive)).toBe(true);
    expect(s.match).toMatchObject({ phase: 'roundEnd', score: [1, 0], lastResult: { round: 1, winner: 'attack', winnerSquad: 0, reason: 'elimination' } });
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'roundEnd', playerScore: 1, lastRoundWon: true, lastWinner: 'attack', lastReason: 'elimination' });
    // Longer than the practice respawn time: still down, no stand-up scheduled.
    const respawn = rt.getDebugConfig().targetRespawnSeconds;
    const roundEndLeft = s.match!.secondsLeft;
    expect(roundEndLeft).toBeGreaterThan(respawn + 0.1);
    s = run(respawn + 0.1);
    expect(s.match?.phase).toBe('roundEnd');
    expect(Object.values(s.targets).every((t) => !t.alive)).toBe(true);
    expect(rt.targetRespawnIn('target-mid')).toBeNull();
    // Round 2: freeze, player on the spawn with a full magazine, every target up with full health and its armor.
    s = run(roundEndLeft - respawn - 0.1 + TICK);
    expect(s.match).toMatchObject({ phase: 'freeze', round: 2, score: [1, 0] });
    expect(s.position.z).toBeCloseTo(L.spawn.z, 1);
    expect(s.weapon).toMatchObject({ id: 'lochin_ar7', magazine: 30, reserve: 90 });
    expect(s.targets['target-mid']).toEqual({ health: 100, armor: 100, alive: true });
    expect(Object.values(s.targets).every((t) => t.alive)).toBe(true);
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'freeze', round: 2 });
    expect(rt.targetDeathAge('target-mid')).toBeNull(); // drawn standing, not lying
    // …and really back: their hitboxes take bullets again (the spawn looks straight at the middle target).
    run(s.match!.secondsLeft + 0.3);
    const hitsBefore = rt.getDebugSnapshot().targetHits['target-mid'] ?? 0;
    input.tap({ attackPressed: true });
    expect(run(TICK).targetHits['target-mid']).toBe(hitsBefore + 1);
  });

  it('when the time runs out the targets take the round; two of three lose the match; restart starts again', async () => {
    const huds: HudSnapshot[] = [];
    const r = rules({ freezeSeconds: 0.2, roundSeconds: 0.5, roundEndSeconds: 0.2, maxRounds: 3, halftimeAfterRound: 1 });
    const { rt, run } = await setup((h) => huds.push(h), { mode: 'rounds', rules: r });
    let s = run(r.freezeSeconds + r.roundSeconds - 0.3 + TICK); // setup already ran 0.3 s of freeze
    expect(s.match).toMatchObject({ phase: 'roundEnd', score: [0, 1], lastResult: { winner: 'defense', reason: 'time' } });
    expect(huds.at(-1)?.round).toMatchObject({ lastRoundWon: false, lastReason: 'time', enemyScore: 1 });
    s = run(r.roundEndSeconds + r.freezeSeconds + r.roundSeconds + r.roundEndSeconds);
    expect(s.match).toMatchObject({ phase: 'matchEnd', round: 2, score: [0, 2], winner: 1, playerTeam: 'attack' });
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'matchEnd', matchResult: 'loss', secondsLeft: 0 });
    s = run(5);
    expect(s.match?.phase).toBe('matchEnd'); // nothing more happens
    rt.restartMatch();
    s = rt.getDebugSnapshot();
    expect(s.match).toMatchObject({ phase: 'freeze', round: 1, score: [0, 0], winner: null, lastResult: null });
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'freeze', round: 1, playerScore: 0, enemyScore: 0, matchResult: null });
  });

  it('grenades are not given back during a round; the next round brings a full set', async () => {
    const r = rules({ freezeSeconds: 0.2, roundSeconds: 4, roundEndSeconds: 0.2 });
    const { input, run } = await setup(undefined, { mode: 'rounds', rules: r });
    run(r.freezeSeconds);
    input.tap({ selectSlot: 4 });
    run(WEAPONS.guldurak_he.deploySeconds + 0.1);
    input.tap({ attack2Pressed: true });
    let s = run((WEAPONS.guldurak_he.detonation.kind === 'timer' ? WEAPONS.guldurak_he.detonation.seconds : 0) + 0.1);
    expect(s.detonations.explosive).toBe(1);
    expect(s.grenades.guldurak_he).toBe(0);
    s = run(r.roundSeconds + r.roundEndSeconds);
    expect(s.match?.round).toBe(2);
    expect(s.grenades.guldurak_he).toBe(1);
    expect(s.grenadesInFlight).toBe(0);
  });
});

describe('GameRuntime: the bomb (TASK 011, D-035)', () => {
  const BOMB = WEAPONS[ROUNDS_BOMB];
  const rules = (r: Partial<typeof TARGET_ROUNDS_RULES>) => ({ ...TARGET_ROUNDS_RULES, ...r });
  /** Live round, the player on site A with the bomb drawn. */
  const onSite = async (r: Partial<typeof TARGET_ROUNDS_RULES>, hud?: (h: HudSnapshot) => void, extra: Partial<GameRuntimeOptions> = {}) => {
    const ctx = await setup(hud, { mode: 'rounds', rules: rules({ freezeSeconds: 0.2, ...r }), ...extra });
    ctx.run(0.2);
    ctx.rt.teleport(L.bombsiteA);
    ctx.input.tap({ selectSlot: 5 });
    ctx.run(BOMB.deploySeconds + 0.1);
    return ctx;
  };

  it('in rounds the player carries the bomb in slot 5; free practice has none', async () => {
    const { rt } = await setup(undefined, { mode: 'rounds' });
    // Site A is painted on the sand: its floor is found with a ray.
    expect(rt.bombsiteMarkers).toEqual([{ id: 'A', x: L.bombsiteA.x, z: L.bombsiteA.z, floorY: expect.closeTo(0, 3), sizeX: 6, sizeZ: 6 }]);
    expect(rt.getDebugSnapshot().bomb).toMatchObject({ status: 'carried', holderId: LOCAL_PLAYER_ID, position: null, plantProgress: 0 });
    expect(rt.getDebugConfig()).toMatchObject({ bombsites: [{ id: 'A' }], bomb: { id: ROUNDS_BOMB, slot: 5, plantSeconds: BOMB.plantSeconds, fuseSeconds: TARGET_ROUNDS_RULES.bombSeconds } });
    rt.dispose();
    const practice = await setup();
    expect(practice.rt.getDebugSnapshot().bomb).toBeNull();
    expect(practice.rt.getDebugConfig().bomb).toBeNull();
    practice.input.tap({ selectSlot: 5 });
    expect(practice.run(0.1).weapon?.slot).toBe(1); // slot 5 is empty
  });

  it('holding the button on the site plants it in plantSeconds, the player held still; then the fuse runs', async () => {
    const huds: HudSnapshot[] = [];
    const { rt, input, run } = await onSite({ bombSeconds: 30 }, (h) => huds.push(h));
    expect(run(0).weapon?.id).toBe(ROUNDS_BOMB);
    const start = rt.getDebugSnapshot().position;
    input.hold = { forward: 1 };
    input.weaponHold = { attack: true };
    input.tap({ attackPressed: true });
    let s = run(BOMB.plantSeconds - 0.1);
    expect(s.bomb).toMatchObject({ status: 'carried' });
    expect(s.bomb!.plantProgress).toBeGreaterThan(0.9);
    expect(horizontalLength({ x: s.position.x - start.x, y: 0, z: s.position.z - start.z })).toBeLessThan(0.01); // held still
    expect(huds.at(-1)?.round?.bomb).toMatchObject({ carried: true, onSite: 'A' });
    expect(huds.at(-1)?.round?.bomb?.plantProgress).toBeGreaterThan(0); // pushed when planting started
    s = run(0.1 + TICK);
    expect(s.bomb).toMatchObject({ status: 'planted', holderId: null, siteId: 'A' });
    expect(s.bomb!.position!.x).toBeCloseTo(start.x, 1);
    expect(s.bomb!.position!.y).toBeLessThan(0.05); // on the ground
    expect(s.match).toMatchObject({ phase: 'planted' });
    expect(s.match!.secondsLeft).toBeGreaterThan(29.9);
    expect(s.weapon?.id).toBe('lochin_ar7'); // the bomb left the hands: the previous weapon is drawn
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'planted', bomb: { status: 'planted', carried: false, siteId: 'A' } });
    const pose = rt.getBombPose(createBombPose());
    expect(pose).toMatchObject({ visible: true, planted: true, defused: false, fuseSeconds: 30 });
    expect(pose.fuseLeft).toBeGreaterThan(29.9);
    expect(pose.y).toBeCloseTo(s.bomb!.position!.y, 5);
    input.weaponHold = {};
    s = run(0.5);
    expect(s.position.z).toBeLessThan(start.z - 1); // free to move again
  });

  it('letting go starts over; off a site or in the freeze time the button does nothing and the player can walk', async () => {
    const { rt, input, run } = await onSite({ freezeSeconds: 2 });
    // Still in the freeze time (1.35 s of 2 s gone): nothing happens.
    input.weaponHold = { attack: true };
    let s = run(0.3);
    expect(s.match?.phase).toBe('freeze');
    expect(s.bomb!.plantProgress).toBe(0);
    s = run(1);
    expect(s.match?.phase).toBe('live');
    expect(s.bomb!.plantProgress).toBeGreaterThan(0);
    input.weaponHold = {};
    expect(run(TICK).bomb!.plantProgress).toBe(0);
    // Off the site: holding the button neither plants nor holds the player still.
    rt.teleport(L.spawn);
    run(0.2);
    input.weaponHold = { attack: true };
    input.hold = { forward: 1 };
    s = run(BOMB.plantSeconds + 0.5);
    expect(s.bomb).toMatchObject({ status: 'carried', plantProgress: 0 });
    expect(s.position.z).toBeLessThan(L.spawn.z - 3);
  });

  it('the fuse running out wins the round with a blast that downs the targets; the next round brings the bomb back', async () => {
    const kills: KillEvent[] = [];
    const { rt, input, run } = await onSite({ bombSeconds: 1, roundEndSeconds: 1 }, undefined, { onKill: (k) => kills.push(k) });
    input.weaponHold = { attack: true };
    run(BOMB.plantSeconds + 0.1);
    input.weaponHold = {};
    const detonationsBefore = rt.getDetonations().version;
    let s = run(1);
    expect(s.match).toMatchObject({ phase: 'roundEnd', score: [1, 0], lastResult: { winner: 'attack', reason: 'detonation' } });
    expect(s.bomb?.status).toBe('exploded');
    const { version, events } = rt.getDetonations();
    expect(version).toBe(detonationsBefore + 1);
    expect(events.at(-1)).toMatchObject({ effect: 'explosive', bomb: true });
    expect(s.detonations.explosive).toBe(0); // grenade statistics stay apart
    // Every target is within the blast radius of site A (walls do not stop it).
    const site = rt.getDebugConfig().bombsites[0]!;
    for (const t of getMapDefinition('training').targets!) {
      expect(Math.hypot(t.position.x - site.center.x, t.position.z - site.center.z)).toBeLessThan(BOMB.explosion.radius * 0.7);
    }
    expect(Object.values(s.targets).every((t) => !t.alive)).toBe(true);
    expect(kills.map((k) => k.weaponId)).toEqual([ROUNDS_BOMB, ROUNDS_BOMB, ROUNDS_BOMB]);
    expect(rt.getBombPose(createBombPose()).visible).toBe(false);
    s = run(1 + TICK);
    expect(s.match).toMatchObject({ phase: 'freeze', round: 2 });
    expect(s.bomb).toMatchObject({ status: 'carried', holderId: LOCAL_PLAYER_ID });
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
  });

  it('downing the targets after the plant wins at once, before the fuse', async () => {
    const { rt, input, run } = await onSite({ bombSeconds: 30 });
    input.weaponHold = { attack: true };
    run(BOMB.plantSeconds + 0.1);
    input.weaponHold = {};
    rt.teleport({ x: 0, y: 0, z: -8 });
    run(0.3);
    for (const [id, head] of Object.entries(rt.getDebugConfig().targetHeads)) {
      for (let i = 0; i < 4 && rt.getDebugSnapshot().targets[id]?.alive; i++) {
        aimAt(rt, input, head);
        input.tap({ attackPressed: true });
        run(0.6);
      }
    }
    const s = rt.getDebugSnapshot();
    expect(s.match).toMatchObject({ phase: 'roundEnd', lastResult: { winner: 'attack', reason: 'elimination' } });
    expect(s.bomb?.status).toBe('planted'); // it never went off
  });

  it('G drops it along the view; the dropper picks it up by walking over it once pickupDelaySeconds have passed', async () => {
    const huds: HudSnapshot[] = [];
    const { rt, input, run } = await onSite({}, (h) => huds.push(h));
    aimAt(rt, input, { x: L.bombsiteA.x, y: 0, z: L.bombsiteA.z - 3 }); // look down and ahead
    input.tap({ dropPressed: true });
    let s = run(TICK);
    expect(s.bomb).toMatchObject({ status: 'dropped', holderId: LOCAL_PLAYER_ID });
    expect(s.weapon?.id).toBe('lochin_ar7');
    expect(huds.at(-1)?.round?.bomb).toMatchObject({ status: 'dropped', carried: false });
    s = run(1.5); // it lands and comes to rest in front of the player
    const lying = s.bomb!.position!;
    expect(lying.y).toBeLessThan(0.3);
    expect(lying.z).toBeLessThan(s.position.z - 0.3);
    const dropPose = rt.getBombPose(createBombPose());
    expect(dropPose).toMatchObject({ visible: true, planted: false, fuseLeft: null });
    expect(dropPose.y).toBeCloseTo(lying.y - WEAPONS[ROUNDS_BOMB].projectileRadius, 2); // bottom of the bomb
    expect(dropPose.y).toBeGreaterThan(-0.05);
    // Walk onto it.
    rt.teleport({ x: lying.x, y: 0, z: lying.z + 0.3 });
    s = run(TICK * 2);
    expect(s.bomb).toMatchObject({ status: 'carried', holderId: LOCAL_PLAYER_ID, position: null });
    expect(s.weapon?.id).toBe('lochin_ar7'); // picked up into slot 5, not drawn
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
  });

  it('the dropper standing on it cannot pick it up before pickupDelaySeconds', async () => {
    const { rt, input, run } = await onSite({});
    aimAt(rt, input, { x: L.bombsiteA.x, y: -5, z: L.bombsiteA.z }); // straight down: it lands at the feet
    input.tap({ dropPressed: true });
    let s = run(BOMB.pickupDelaySeconds - 0.1);
    expect(s.bomb?.status).toBe('dropped');
    expect(distanceTo(s.bomb!.position!, s.position)).toBeLessThan(BOMB.pickupRadius);
    s = run(0.2);
    expect(s.bomb?.status).toBe('carried');
  });

  it('a respawn or a new primary keeps the bomb in slot 5', async () => {
    const { rt, input, run } = await setup(undefined, { mode: 'rounds', rules: rules({ freezeSeconds: 0.2 }) });
    rt.respawn();
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
    rt.setSettings({ ...DEFAULT_USER_SETTINGS, trainingPrimary: 'burgut_sr1' });
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
  });
});

const distanceTo = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

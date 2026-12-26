import { afterEach, describe, expect, it } from 'vitest';
import {
  BUY_CATEGORIES,
  DEFAULT_AUDIO_CONFIG,
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_ECONOMY_CONFIG,
  DEFAULT_MOUSE_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  DEFAULT_TARGET_CONFIG,
  DEFAULT_RENDER_CONFIG,
  DEFAULT_USER_SETTINGS,
  EMPTY_MOVEMENT_INPUT,
  ROUNDS_BOMB,
  ROUNDS_START_LOADOUT,
  TARGET_ROUNDS_RULES,
  TRAINING_LOADOUT,
  EMPTY_WEAPON_INPUT,
  WEAPONS,
  bombBeepPeriod,
  degToRad,
  horizontalLength,
  type HitZone,
  type MapDefinition,
  type MovementInput,
  type Vec3,
  type WeaponInput,
  type WeaponSlot,
} from '@tactical/shared';
import {
  SAROB_LANDMARKS as S,
  SOHIL_LANDMARKS as K,
  TRAINING_GROUND_LANDMARKS as L,
  applyDamage,
  createHealthState,
  damageAtDistance,
  getMapDefinition,
  spawnsFor,
} from '@tactical/game-logic';
import { GameRuntime, type GameRuntimeOptions } from './GameRuntime';
import {
  LOCAL_PLAYER_ID,
  createBombPose,
  createViewmodelState,
  type CameraPose,
  type HudSnapshot,
  type InputSource,
  type KillEvent,
  type SoundEvent,
  type SoundKind,
  type TargetHitEvent,
  type UiInput,
} from './types';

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
  /** Menu keys: `scoreboard` is held, `buyMenu()` presses B once. */
  scoreboard = false;
  private buyMenuOnce = false;
  buyMenu(): void {
    this.buyMenuOnce = true;
  }
  sampleUi(): UiInput {
    const buyMenuPressed = this.buyMenuOnce;
    this.buyMenuOnce = false;
    return { buyMenuPressed, scoreboard: this.scoreboard };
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

/** Number keys one tick apart: a buy menu category, then an item in it (D-042). Returns the last snapshot. */
const pressKeys = (input: ScriptedInput, run: (s: number) => ReturnType<GameRuntime['getDebugSnapshot']>, ...keys: WeaponSlot[]) => {
  let s = run(0);
  for (const key of keys) {
    input.tap({ selectSlot: key });
    s = run(TICK);
  }
  return s;
};

/** Number keys of the buy menu (D-042): the categories, and in "Rifles" the attackers' / defenders' rifle at 1. */
const MENU = { pistols: 1, heavy: 2, smgs: 3, rifles: 4, grenades: 5 } as const;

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

  it("starts on an attackers' spawn: spawnIndex picks one of them and wraps around (D-038)", async () => {
    const attack = spawnsFor(getMapDefinition('training'), 'attack');
    for (const [index, spawn] of [[0, attack[0]!], [1, attack[1]!], [attack.length, attack[0]!]] as const) {
      const { rt } = await setup(undefined, { spawnIndex: index });
      const s = rt.getDebugSnapshot();
      expect([s.position.x, s.position.z]).toEqual([expect.closeTo(spawn.position.x, 2), expect.closeTo(spawn.position.z, 2)]);
      expect(s.yaw).toBe(spawn.yaw);
      rt.dispose();
    }
    const { rt } = await setup();
    expect(rt.getDebugConfig()).toMatchObject({ mapId: 'training' });
    expect(rt.getDebugConfig().spawns.map((sp) => sp.team)).toEqual(['attack', 'attack', 'defense', 'defense']);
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
    // The whole set, bought weapons too, with pellets and bursts (e2e reads them instead of copying, D-042).
    expect(config.arsenal.map((w) => w.id)).toEqual(Object.keys(weapons));
    expect(config.arsenal.find((w) => w.id === 'lochin_ar7')).toMatchObject({ name: 'Sinov AR', pellets: 1, burstShots: null });
    expect(config.arsenal.find((w) => w.id === 'tofon_d12')).toMatchObject({ pellets: WEAPONS.tofon_d12.pellets, burstShots: null });
    expect(config.arsenal.find((w) => w.id === 'uchqun_p3')).toMatchObject({ pellets: 1, burstShots: WEAPONS.uchqun_p3.burst?.shots });
    expect(config.arsenal.find((w) => w.id === 'tig_knife')).toMatchObject({ pellets: 0, burstShots: null });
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

  it('viewmodel state: weapon (its model), draw progress, attack age, reload, scope', async () => {
    const { rt, input, run } = await setup(undefined, { settings: sniperSettings });
    const vm = createViewmodelState();
    rt.getViewmodelState(vm);
    expect(vm).toMatchObject({ weaponId: 'burgut_sr1', deploy: 1, reload: null, scoped: false });
    expect(vm.attackAge).toBe(Number.POSITIVE_INFINITY);
    input.tap({ attackPressed: true });
    run(TICK);
    rt.getViewmodelState(vm);
    expect(vm.attackAge).toBeLessThan(0.05);
    input.tap({ selectSlot: 3 });
    run(KNIFE.deploySeconds / 2);
    rt.getViewmodelState(vm);
    expect(vm.weaponId).toBe('tig_knife');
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
    expect(rt.getViewmodelState(vm).weaponId).toBe('guldurak_he');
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
    // A fixed loadout: the rifle the player would have bought (D-037).
    const { rt, input, run } = await setup((h) => huds.push(h), { mode: 'rounds', rules: r, loadout: TRAINING_LOADOUT });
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

  it('grenades are not given back: a thrown one is gone in the next round too (grenades are bought, D-037)', async () => {
    const r = rules({ freezeSeconds: 0.2, roundSeconds: 4, roundEndSeconds: 0.2 });
    const { input, run } = await setup(undefined, { mode: 'rounds', rules: r, loadout: TRAINING_LOADOUT });
    run(r.freezeSeconds);
    input.tap({ selectSlot: 4 });
    run(WEAPONS.guldurak_he.deploySeconds + 0.1);
    input.tap({ attack2Pressed: true });
    let s = run((WEAPONS.guldurak_he.detonation.kind === 'timer' ? WEAPONS.guldurak_he.detonation.seconds : 0) + 0.1);
    expect(s.detonations.explosive).toBe(1);
    expect(s.grenades.guldurak_he).toBe(0);
    s = run(r.roundSeconds + r.roundEndSeconds);
    expect(s.match?.round).toBe(2);
    expect(s.grenades).toMatchObject({ guldurak_he: 0, chaqin_fb: WEAPONS.chaqin_fb.maxCarry, tuman_sg: 1 });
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
    // Site A is painted on the sand, site B on top of the ramp platform: each floor is found with a ray.
    expect(rt.bombsiteMarkers).toEqual([
      { id: 'A', x: L.bombsiteA.x, z: L.bombsiteA.z, floorY: expect.closeTo(0, 3), sizeX: 6, sizeZ: 6 },
      { id: 'B', x: L.bombsiteB.x, z: L.bombsiteB.z, floorY: expect.closeTo(L.bombsiteB.y, 3), sizeX: 5, sizeZ: 5 },
    ]);
    expect(rt.getDebugSnapshot().bomb).toMatchObject({ status: 'carried', holderId: LOCAL_PLAYER_ID, position: null, plantProgress: 0 });
    expect(rt.getDebugConfig()).toMatchObject({ bombsites: [{ id: 'A' }, { id: 'B' }], bomb: { id: ROUNDS_BOMB, slot: 5, plantSeconds: BOMB.plantSeconds, fuseSeconds: TARGET_ROUNDS_RULES.bombSeconds } });
    rt.dispose();
    const practice = await setup();
    expect(practice.rt.getDebugSnapshot().bomb).toBeNull();
    expect(practice.rt.getDebugConfig().bomb).toBeNull();
    // No bomb, no site paint: painted sites without a bomb looked like planting was broken (user report, 0.12.0).
    expect(practice.rt.bombsiteMarkers).toEqual([]);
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
    expect(s.weapon?.id).toBe('qalqon_p9'); // the bomb left the hands: the previous weapon (the pistol) is drawn
    expect(huds.at(-1)?.round).toMatchObject({ phase: 'planted', bomb: { status: 'planted', carried: false, siteId: 'A' } });
    const pose = rt.getBombPose(createBombPose());
    expect(pose).toMatchObject({ visible: true, planted: true, defused: false, fuseSeconds: 30 });
    expect(pose.fuseLeft).toBeGreaterThan(29.9);
    expect(pose.y).toBeCloseTo(s.bomb!.position!.y, 5);
    input.weaponHold = {};
    s = run(0.5);
    expect(s.position.z).toBeLessThan(start.z - 1); // free to move again
  });

  it('site B on top of the ramp platform: the HUD names it, the bomb is planted there and lies on the platform (D-038)', async () => {
    const huds: HudSnapshot[] = [];
    const { rt, input, run } = await setup((h) => huds.push(h), { mode: 'rounds', rules: rules({ freezeSeconds: 0.2 }) });
    run(0.2);
    rt.teleport(L.bombsiteB);
    input.tap({ selectSlot: 5 });
    let s = run(BOMB.deploySeconds + 0.1);
    expect(s.grounded).toBe(true);
    expect(s.position.y).toBeCloseTo(L.bombsiteB.y, 1);
    expect(s.weapon?.id).toBe(ROUNDS_BOMB);
    input.weaponHold = { attack: true };
    input.tap({ attackPressed: true });
    run(TICK);
    expect(huds.at(-1)?.round?.bomb).toMatchObject({ carried: true, onSite: 'B' }); // pushed when planting started
    s = run(BOMB.plantSeconds);
    expect(s.bomb).toMatchObject({ status: 'planted', siteId: 'B' });
    expect(s.bomb!.position!.y).toBeCloseTo(L.bombsiteB.y, 1);
    expect(s.match?.phase).toBe('planted');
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
    expect(s.weapon?.id).toBe('qalqon_p9');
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
    expect(s.weapon?.id).toBe('qalqon_p9'); // picked up into slot 5, not drawn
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

  it('a respawn, a bought primary or the training-primary setting keeps the bomb in slot 5', async () => {
    const economy = { ...DEFAULT_ECONOMY_CONFIG, startMoney: 5000 };
    const { rt, input, run } = await setup(undefined, { mode: 'rounds', rules: rules({ freezeSeconds: 2 }), economy });
    rt.respawn();
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
    input.buyMenu();
    run(TICK);
    expect(pressKeys(input, run, MENU.rifles, 1).weapon?.id).toBe('lochin_ar7');
    rt.setSettings({ ...DEFAULT_USER_SETTINGS, trainingPrimary: 'burgut_sr1' }); // rounds have no training primary
    expect(run(TICK).weapon?.id).toBe('lochin_ar7');
    rt.respawn(); // the safety net is no death: what was bought stays
    expect(run(TICK).weapon?.id).toBe('lochin_ar7');
    input.buyMenu(); // after a purchase the menu is back at its categories: one B closes it, the number keys switch weapons
    expect(run(TICK).economy?.menuOpen).toBe(false);
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
  });
});

const distanceTo = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('GameRuntime: money, buying and the scoreboard (TASK 012, D-037)', () => {
  const E = DEFAULT_ECONOMY_CONFIG;
  const BOMB = WEAPONS[ROUNDS_BOMB];
  const RANGE = { x: 0, y: 0, z: -8 };
  const rules = (r: Partial<typeof TARGET_ROUNDS_RULES>) => ({ ...TARGET_ROUNDS_RULES, ...r });
  const rounds = (r: Partial<typeof TARGET_ROUNDS_RULES>, extra: Partial<GameRuntimeOptions> = {}, hud?: (h: HudSnapshot) => void) =>
    setup(hud, { mode: 'rounds', rules: rules(r), ...extra });
  const killAll = (rt: GameRuntime, input: ScriptedInput, run: (s: number) => ReturnType<GameRuntime['getDebugSnapshot']>) => {
    for (const [id, head] of Object.entries(rt.getDebugConfig().targetHeads)) {
      for (let i = 0; i < 6 && rt.getDebugSnapshot().targets[id]?.alive; i++) {
        aimAt(rt, input, head);
        input.tap({ attackPressed: true });
        run(0.6);
      }
    }
    return rt.getDebugSnapshot();
  };

  it('rounds start with the pistol, the knife and the start money; the HUD shows the buy time only in the buy zone', async () => {
    const huds: HudSnapshot[] = [];
    const r = { freezeSeconds: 2, buyTimeSeconds: 3 };
    const { rt, run } = await rounds(r, {}, (h) => huds.push(h));
    expect(rt.getDebugConfig().loadout.map((w) => w.id)).toEqual([...ROUNDS_START_LOADOUT]);
    let s = run(TICK);
    expect(s.weapon?.id).toBe('qalqon_p9');
    expect(s.economy).toMatchObject({ money: E.startMoney, canBuy: true, menuOpen: false, lossStreak: [0, 0] });
    rt.update(0.11); // a HUD push
    expect(huds.at(-1)?.round?.economy).toMatchObject({
      money: E.startMoney,
      buySecondsLeft: Math.ceil(r.freezeSeconds - 0.3 + r.buyTimeSeconds),
      category: null,
      categories: [],
      items: [],
    });
    rt.teleport(RANGE); // out of the zone
    s = run(TICK);
    expect(s.economy?.canBuy).toBe(false);
    rt.update(0.11);
    expect(huds.at(-1)?.round?.economy.buySecondsLeft).toBeNull();
    const menu = rt.getDebugConfig().economy!.menu;
    expect(menu.map((i) => i.id)).toEqual(BUY_CATEGORIES.flatMap((c) => c.items));
    const entry = (id: string) => menu.find((i) => i.id === id);
    expect(entry('lochin_ar7')).toMatchObject({ category: 'rifles', categoryKey: MENU.rifles, keys: { attack: 1, defense: null }, price: WEAPONS.lochin_ar7.price });
    expect(entry('sunqor_m4')).toMatchObject({ categoryKey: MENU.rifles, keys: { attack: null, defense: 1 } });
    expect(entry('burgut_sr1')).toMatchObject({ categoryKey: MENU.rifles, keys: { attack: 3, defense: 3 } });
    expect(entry('tuman_sg')).toMatchObject({ category: 'grenades', categoryKey: MENU.grenades, keys: { attack: 3, defense: 3 } });
  });

  it('B opens the categories, a number opens one and the next buys; what cannot be bought costs nothing; B goes back, then closes', async () => {
    const huds: HudSnapshot[] = [];
    const r = { freezeSeconds: 1, buyTimeSeconds: 1 };
    const { input, run } = await rounds(r, { economy: { ...E, startMoney: 3000 } }, (h) => huds.push(h));
    const menu = () => huds.at(-1)?.round?.economy;
    input.buyMenu();
    let s = run(TICK);
    expect(s.economy).toMatchObject({ menuOpen: true, menuCategory: null });
    expect(menu()).toMatchObject({ menuOpen: true, category: null, items: [] }); // pushed at once, not at 10 Hz
    expect(menu()?.categories).toEqual(BUY_CATEGORIES.map((c, i) => ({ key: i + 1, id: c.id })));
    s = pressKeys(input, run, MENU.rifles); // a category: no weapon switch, nothing bought
    expect(s.economy).toMatchObject({ menuCategory: 'rifles', purchases: 0 });
    expect(s.weapon?.id).toBe('qalqon_p9');
    expect(menu()).toMatchObject({ category: 'rifles', categories: [] });
    // The attackers see their own rifle, not the defenders' one.
    expect(menu()?.items.map((i) => [i.key, i.id, i.price, i.refusal])).toEqual([
      [1, 'lochin_ar7', WEAPONS.lochin_ar7.price, null],
      [2, 'kalxat_sr2', WEAPONS.kalxat_sr2.price, null],
      [3, 'burgut_sr1', WEAPONS.burgut_sr1.price, 'money'],
    ]);
    expect(menu()?.items[0]?.name).toBe(WEAPONS.lochin_ar7.name);
    s = pressKeys(input, run, 3); // too expensive: nothing happens (and it is no switch to the knife slot)
    expect(s.economy).toMatchObject({ money: 3000, purchases: 0, menuCategory: 'rifles' });
    expect(s.weapon?.id).toBe('qalqon_p9');
    s = pressKeys(input, run, 4); // no item at 4: nothing either
    expect(s.economy).toMatchObject({ purchases: 0, menuCategory: 'rifles' });
    s = pressKeys(input, run, 1);
    expect(s.weapon?.id).toBe('lochin_ar7');
    expect(s.economy).toMatchObject({ money: 3000 - WEAPONS.lochin_ar7.price, purchases: 1, menuCategory: null }); // back at the top
    s = pressKeys(input, run, MENU.grenades, 1); // HE: bought, the knife (slot 3) is not drawn
    expect(s.weapon?.id).toBe('lochin_ar7');
    expect(s.grenades.guldurak_he).toBe(1);
    expect(s.economy?.money).toBe(0);
    pressKeys(input, run, MENU.grenades);
    expect(menu()?.items[1]).toMatchObject({ id: 'chaqin_fb', refusal: 'money' });
    input.buyMenu(); // B in a category goes back to the categories
    expect(run(TICK).economy).toMatchObject({ menuOpen: true, menuCategory: null });
    input.buyMenu(); // B at the top closes
    expect(run(TICK).economy?.menuOpen).toBe(false);
    input.tap({ selectSlot: 3 });
    expect(run(0.1).weapon?.id).toBe('tig_knife'); // closed: numbers switch weapons again
    input.buyMenu();
    expect(run(TICK).economy).toMatchObject({ menuOpen: true, menuCategory: null }); // it opens at the top again
    pressKeys(input, run, MENU.pistols);
    s = run(r.freezeSeconds + r.buyTimeSeconds); // the buy time ends
    expect(s.match?.phase).toBe('live');
    expect(s.economy).toMatchObject({ canBuy: false, menuOpen: false, menuCategory: null });
    input.buyMenu();
    expect(run(TICK).economy?.menuOpen).toBe(false); // B does nothing once buying is over
  });

  it('leaving the buy zone closes the menu; free practice has no money, menu or scoreboard', async () => {
    const { rt, input, run } = await rounds({ freezeSeconds: 3 });
    input.buyMenu();
    expect(run(TICK).economy?.menuOpen).toBe(true);
    pressKeys(input, run, MENU.rifles);
    rt.teleport(RANGE);
    expect(run(TICK).economy?.menuOpen).toBe(false);
    rt.teleport(L.spawn); // back in the zone: B opens the menu at its top, not in the category left open
    run(TICK);
    input.buyMenu();
    expect(run(TICK).economy).toMatchObject({ menuOpen: true, menuCategory: null });
    rt.dispose();
    const practice = await setup();
    practice.input.buyMenu();
    practice.input.scoreboard = true;
    practice.input.tap({ selectSlot: 3 });
    const s = practice.run(0.1);
    expect(s.economy).toBeNull();
    expect(s.weapon?.id).toBe('tig_knife');
    expect(practice.rt.getHudSnapshot().round).toBeNull();
  });

  it("a category with nothing for the player's side does not open, nor a number without a category", async () => {
    const huds: HudSnapshot[] = [];
    const buyCategories = [
      { id: 'rifles', items: ['sunqor_m4'] }, // only the defenders' rifle: empty for an attacker
      { id: 'grenades', items: ['guldurak_he'] },
    ] as const;
    const { input, run } = await rounds({ freezeSeconds: 2 }, { buyCategories }, (h) => huds.push(h));
    input.buyMenu();
    run(TICK);
    expect(huds.at(-1)?.round?.economy.categories).toEqual([{ key: 1, id: 'rifles' }, { key: 2, id: 'grenades' }]);
    expect(pressKeys(input, run, 1).economy).toMatchObject({ menuOpen: true, menuCategory: null });
    expect(pressKeys(input, run, 3).economy).toMatchObject({ menuOpen: true, menuCategory: null });
    expect(pressKeys(input, run, 2).economy?.menuCategory).toBe('grenades');
    expect(huds.at(-1)?.round?.economy.items.map((i) => i.id)).toEqual(['guldurak_he']);
  });

  it('kills pay by weapon kind and a won round the win money; lost rounds pay more with every loss in a row; money is capped', async () => {
    const won = await rounds({ freezeSeconds: 0.2, roundSeconds: 60, roundEndSeconds: 4 }, { loadout: TRAINING_LOADOUT });
    won.run(0.2);
    won.rt.teleport(RANGE);
    won.run(0.3);
    let s = killAll(won.rt, won.input, won.run);
    expect(s.match?.phase).toBe('roundEnd');
    expect(s.economy).toMatchObject({ money: E.startMoney + 3 * E.killReward.rifle + E.winReward.elimination, matchKills: 3, lossStreak: [0, 1] });
    const hud = won.rt.getHudSnapshot().round?.economy;
    expect(hud).toMatchObject({ lastGain: E.winReward.elimination, gainSeq: 4 });
    won.rt.dispose();

    const lost = await rounds({ freezeSeconds: 0.2, roundSeconds: 0.3, roundEndSeconds: 0.2, maxRounds: 7 });
    const round = 0.2 + 0.3 + 0.2;
    s = lost.run(round * 3 - 0.3 + TICK);
    expect(s.match).toMatchObject({ round: 4, score: [0, 3] });
    expect(s.economy).toMatchObject({ money: E.startMoney + 3 * E.lossReward + 3 * E.lossStreakStep, lossStreak: [3, 0] });
    lost.rt.dispose();

    const capped = await rounds({ freezeSeconds: 0.2, roundSeconds: 0.3, roundEndSeconds: 0.2 }, { economy: { ...E, startMoney: 1000, maxMoney: 2000 } });
    expect(capped.run(0.5).economy?.money).toBe(2000);
  });

  it('the plant pays the planter; a bought rifle stays for the next round, loaded again; restart brings back the start', async () => {
    const r = { freezeSeconds: 0.6, bombSeconds: 0.5, roundEndSeconds: 0.2 };
    const { rt, input, run } = await rounds(r, { economy: { ...E, startMoney: 5000 } });
    input.buyMenu();
    run(TICK);
    pressKeys(input, run, MENU.rifles, 1);
    input.buyMenu();
    run(WEAPONS.lochin_ar7.deploySeconds + 0.1); // live, the rifle drawn and ready
    aimAt(rt, input, { x: L.spawn.x, y: -5, z: L.spawn.z - 3 }); // at the sand: no kill money
    input.weaponHold = { attack: true };
    let s = run(0.3);
    input.weaponHold = {};
    expect(s.weapon?.id).toBe('lochin_ar7');
    expect(s.weapon!.magazine).toBeLessThan(WEAPONS.lochin_ar7.magazineSize);
    rt.teleport(L.bombsiteA);
    input.tap({ selectSlot: 5 });
    run(BOMB.deploySeconds + 0.1);
    input.weaponHold = { attack: true };
    s = run(BOMB.plantSeconds + 0.1);
    input.weaponHold = {};
    expect(s.bomb?.status).toBe('planted');
    expect(s.economy?.money).toBe(5000 - WEAPONS.lochin_ar7.price + E.plantReward);
    s = run(r.bombSeconds + 0.1);
    expect(s.match?.lastResult?.reason).toBe('detonation');
    expect(s.economy?.money).toBe(5000 - WEAPONS.lochin_ar7.price + E.plantReward + E.winReward.detonation); // bomb kills pay 0
    s = run(r.roundEndSeconds + TICK);
    expect(s.match).toMatchObject({ round: 2, phase: 'freeze' });
    expect(s.weapon).toMatchObject({ id: 'lochin_ar7', magazine: WEAPONS.lochin_ar7.magazineSize, reserve: WEAPONS.lochin_ar7.reserveAmmo });
    input.tap({ selectSlot: 5 });
    expect(run(0.1).weapon?.id).toBe(ROUNDS_BOMB);
    rt.restartMatch();
    s = run(TICK);
    expect(s.weapon?.id).toBe('qalqon_p9');
    expect(s.economy).toMatchObject({ money: 5000, matchKills: 0, lossStreak: [0, 0], targetDeaths: { 'target-near': 0, 'target-mid': 0, 'target-far': 0 } });
  });

  it('at halftime the sides swap and everyone starts over with the start money and the start loadout', async () => {
    const r = { freezeSeconds: 0.3, roundSeconds: 0.3, roundEndSeconds: 0.2, maxRounds: 3, halftimeAfterRound: 1, swapSides: true };
    const { input, run } = await rounds(r, { economy: { ...E, startMoney: 5000 } });
    input.buyMenu();
    run(TICK);
    let s = pressKeys(input, run, MENU.rifles, 1);
    expect(s.weapon?.id).toBe('lochin_ar7');
    s = run(0.3); // round 1 is lost on time
    expect(s.match).toMatchObject({ phase: 'roundEnd', swapped: false });
    expect(s.economy).toMatchObject({ money: 5000 - WEAPONS.lochin_ar7.price + E.lossReward, lossStreak: [1, 0] });
    s = run(r.roundEndSeconds);
    expect(s.match).toMatchObject({ round: 2, phase: 'freeze', swapped: true, playerTeam: 'defense' });
    // Now a defender: on the defenders' spawn by the north wall, buying in their zone (D-038).
    expect([s.position.x, s.position.z]).toEqual([expect.closeTo(L.defenseSpawn.x, 2), expect.closeTo(L.defenseSpawn.z, 2)]);
    expect(s.yaw).toBe(Math.PI);
    expect(s.economy).toMatchObject({ money: 5000, lossStreak: [0, 0], canBuy: true });
    expect(s.bomb).toBeNull(); // defenders carry no bomb
    expect(s.weapon?.id).toBe('qalqon_p9');
    input.tap({ selectSlot: 1 }); // the rifle is gone: slot 1 is empty
    expect(run(0.1).weapon?.id).toBe('qalqon_p9');
    // A defender's rifle key buys the defenders' rifle (D-042); the attackers' one is not offered.
    input.buyMenu();
    run(TICK);
    pressKeys(input, run, MENU.rifles);
    expect(run(0).economy?.menuCategory).toBe('rifles');
    s = pressKeys(input, run, 1);
    expect(s.weapon?.id).toBe('sunqor_m4');
    expect(s.economy?.money).toBe(5000 - WEAPONS.sunqor_m4.price);
  });

  it('Tab shows the scoreboard at once: the player with kills and money, each target with deaths and whether it is up', async () => {
    const huds: HudSnapshot[] = [];
    const { rt, input, run } = await rounds({ freezeSeconds: 0.2, roundSeconds: 60 }, { loadout: TRAINING_LOADOUT }, (h) => huds.push(h));
    run(0.2);
    rt.teleport(RANGE);
    run(0.3);
    const near = rt.getDebugConfig().targetHeads['target-near']!;
    for (let i = 0; i < 4 && rt.getDebugSnapshot().targets['target-near']?.alive; i++) {
      aimAt(rt, input, near);
      input.tap({ attackPressed: true });
      run(0.6);
    }
    expect(huds.at(-1)?.round?.scoreboard).toBeNull();
    input.scoreboard = true;
    const before = huds.length;
    run(TICK);
    expect(huds.length).toBe(before + 1);
    const board = huds.at(-1)?.round?.scoreboard;
    expect(board?.rows).toEqual([
      { id: 'player', isPlayer: true, team: 'attack', kills: 1, deaths: 0, alive: true, money: E.startMoney + E.killReward.rifle },
      { id: 'target-near', isPlayer: false, team: 'defense', kills: 0, deaths: 1, alive: false, money: null },
      { id: 'target-mid', isPlayer: false, team: 'defense', kills: 0, deaths: 0, alive: true, money: null },
      { id: 'target-far', isPlayer: false, team: 'defense', kills: 0, deaths: 0, alive: true, money: null },
    ]);
    input.scoreboard = false;
    run(TICK);
    expect(huds.at(-1)?.round?.scoreboard).toBeNull();
  });
});

/**
 * Holds W (and Shift) and turns towards each waypoint in turn, like a player; fails if the player is stuck for a
 * second or the route takes too long. Returns the seconds it took (TASK 014–015 map routes).
 */
const walkRoute = (rt: GameRuntime, input: ScriptedInput, route: readonly Vec3[], maxSeconds = 30) => {
  let ticks = 0;
  let lastCheck = rt.getDebugSnapshot().position;
  for (const wp of route) {
    for (;;) {
      const s = rt.getDebugSnapshot();
      if (Math.hypot(wp.x - s.position.x, wp.z - s.position.z) < 0.6) break;
      input.hold = { forward: 1, sprint: true, yaw: yawTowards(s.position, wp) };
      rt.tick();
      ticks++;
      if (ticks % 64 === 0) {
        const p = rt.getDebugSnapshot().position;
        expect(Math.hypot(p.x - lastCheck.x, p.z - lastCheck.z), `stuck at ${JSON.stringify(p)} on the way to ${JSON.stringify(wp)}`).toBeGreaterThan(1);
        lastCheck = p;
      }
      expect(ticks * TICK, `route too long, at ${JSON.stringify(s.position)}`).toBeLessThan(maxSeconds);
    }
  }
  input.hold = {};
  return ticks * TICK;
};
const onSite = (map: MapDefinition, p: Vec3, id: string) => {
  const site = map.bombsites!.find((b) => b.id === id)!;
  return Math.abs(p.x - site.center.x) < site.size.x / 2 && Math.abs(p.z - site.center.z) < site.size.z / 2;
};

describe('GameRuntime on Sarob — Map 1 (TASK 014, D-039, real Rapier physics)', () => {
  const BOMB = WEAPONS[ROUNDS_BOMB];
  const sarob = getMapDefinition('sarob');

  it("loads Sarob: the player on the first attackers' spawn, on the sand, facing north-east; five targets; both site floors on the ground", async () => {
    const { rt } = await setup(undefined, { mapId: 'sarob', mode: 'rounds' });
    const s = rt.getDebugSnapshot();
    expect([s.position.x, s.position.z]).toEqual([expect.closeTo(S.attackSpawn.x, 2), expect.closeTo(S.attackSpawn.z, 2)]);
    expect(s.grounded).toBe(true);
    expect(s.surface).toBe('sand');
    expect(s.yaw).toBeCloseTo(-Math.PI / 4, 9);
    expect(Object.keys(s.targets)).toEqual(['sarob-a-site', 'sarob-a-tower', 'sarob-mid', 'sarob-b-site', 'sarob-b-arcade']);
    expect(Object.values(s.targets).every((t) => t.alive)).toBe(true);
    const cfg = rt.getDebugConfig();
    expect(cfg.mapId).toBe('sarob');
    expect(cfg.spawns.map((sp) => sp.team)).toEqual([...Array(5).fill('attack'), ...Array(5).fill('defense')]);
    expect(rt.bombsiteMarkers.map((m) => [m.id, m.floorY])).toEqual([
      ['A', expect.closeTo(0, 3)],
      ['B', expect.closeTo(0, 3)],
    ]);
  });

  it('walks from the spawn along the long west street into the fortress yard onto site A', async () => {
    const { rt, input } = await setup(undefined, { mapId: 'sarob' });
    const seconds = walkRoute(rt, input, [...S.longStreetRoute, S.siteA]);
    expect(onSite(sarob, rt.getDebugSnapshot().position, 'A')).toBe(true);
    // Sprinting with the rifle: a long way, but well under the round time.
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(20);
  });

  it('walks from the spawn along the market street through the caravanserai gate onto site B', async () => {
    const { rt, input } = await setup(undefined, { mapId: 'sarob' });
    const seconds = walkRoute(rt, input, [...S.marketRoute, S.siteB]);
    expect(onSite(sarob, rt.getDebugSnapshot().position, 'B')).toBe(true);
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(20);
  });

  it("climbs the stairs onto site A's 2 m tower", async () => {
    const { rt, input, run } = await setup(undefined, { mapId: 'sarob' });
    rt.teleport(S.towerStairsBottom);
    run(0.2);
    input.hold = { forward: 1, yaw: 0 }; // north, up the stairs
    let top = 0;
    for (let i = 0; i < 64 * 3; i++) {
      rt.tick();
      const s = rt.getDebugSnapshot();
      if (s.grounded) top = Math.max(top, s.position.y);
    }
    expect(top).toBeGreaterThan(S.towerTop.y - 0.05);
    expect(rt.getDebugSnapshot().position.z).toBeLessThan(S.towerTop.z + 1.5); // on the platform, not stuck on a step
  });

  it('rounds: the bomb is planted on either site, on the ground', async () => {
    for (const [id, at] of [['A', S.siteA], ['B', S.siteB]] as const) {
      const huds: HudSnapshot[] = [];
      const { rt, input, run } = await setup((h) => huds.push(h), {
        mapId: 'sarob',
        mode: 'rounds',
        rules: { ...TARGET_ROUNDS_RULES, freezeSeconds: 0.2 },
      });
      run(0.2);
      rt.teleport(at);
      input.tap({ selectSlot: 5 });
      run(BOMB.deploySeconds + 0.1);
      input.weaponHold = { attack: true };
      input.tap({ attackPressed: true });
      run(TICK);
      expect(huds.at(-1)?.round?.bomb).toMatchObject({ carried: true, onSite: id });
      const s = run(BOMB.plantSeconds);
      expect(s.bomb).toMatchObject({ status: 'planted', siteId: id });
      expect(s.bomb!.position!.y).toBeLessThan(0.05);
      rt.dispose();
    }
  });
});

describe('GameRuntime on Sohil — Map 2 (TASK 015, real Rapier physics)', () => {
  const BOMB = WEAPONS[ROUNDS_BOMB];
  const sohil = getMapDefinition('sohil');

  it("loads Sohil: the player on the first attackers' spawn, on the cobbles, facing north; five targets; both site floors on the ground", async () => {
    const { rt } = await setup(undefined, { mapId: 'sohil', mode: 'rounds' });
    const s = rt.getDebugSnapshot();
    expect([s.position.x, s.position.z]).toEqual([expect.closeTo(K.attackSpawn.x, 2), expect.closeTo(K.attackSpawn.z, 2)]);
    expect(s.grounded).toBe(true);
    expect(s.surface).toBe('concrete');
    expect(s.yaw).toBe(0);
    expect(Object.keys(s.targets)).toEqual(['sohil-a-site', 'sohil-a-deck', 'sohil-mid', 'sohil-b-site', 'sohil-b-yard']);
    expect(Object.values(s.targets).every((t) => t.alive)).toBe(true);
    const cfg = rt.getDebugConfig();
    expect(cfg.mapId).toBe('sohil');
    expect(cfg.spawns.map((sp) => sp.team)).toEqual([...Array(5).fill('attack'), ...Array(5).fill('defense')]);
    expect(rt.bombsiteMarkers.map((m) => [m.id, m.floorY])).toEqual([
      ['A', expect.closeTo(0, 3)],
      ['B', expect.closeTo(0, 3)],
    ]);
  });

  it('walks from the spawn along the south street and the quay road into the harbour onto site A', async () => {
    const { rt, input } = await setup(undefined, { mapId: 'sohil' });
    const seconds = walkRoute(rt, input, [...K.quayRoute, K.siteA]);
    expect(onSite(sohil, rt.getDebugSnapshot().position, 'A')).toBe(true);
    // The long way round: about 95 m sprinting with the rifle, still well under the round time.
    expect(seconds).toBeGreaterThan(12);
    expect(seconds).toBeLessThan(25);
  });

  it('walks from the spawn up the mid street, across the plaza and through the west alley onto site B', async () => {
    const { rt, input } = await setup(undefined, { mapId: 'sohil' });
    const seconds = walkRoute(rt, input, [...K.midRoute, K.siteB]);
    expect(onSite(sohil, rt.getDebugSnapshot().position, 'B')).toBe(true);
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(20);
  });

  it("climbs the stairs east onto site A's 2 m loading deck", async () => {
    const { rt, input, run } = await setup(undefined, { mapId: 'sohil' });
    rt.teleport(K.deckStairsBottom);
    run(0.2);
    input.hold = { forward: 1, yaw: -Math.PI / 2 }; // east, up the stairs
    let top = 0;
    for (let i = 0; i < 64 * 3; i++) {
      rt.tick();
      const s = rt.getDebugSnapshot();
      if (s.grounded) top = Math.max(top, s.position.y);
    }
    expect(top).toBeGreaterThan(K.deckTop.y - 0.05);
    expect(rt.getDebugSnapshot().position.x).toBeGreaterThan(K.deckTop.x - 1.5); // on the deck, not stuck on a step
  });

  it('rounds: the bomb is planted on either site, on the ground', async () => {
    for (const [id, at] of [['A', K.siteA], ['B', K.siteB]] as const) {
      const huds: HudSnapshot[] = [];
      const { rt, input, run } = await setup((h) => huds.push(h), {
        mapId: 'sohil',
        mode: 'rounds',
        rules: { ...TARGET_ROUNDS_RULES, freezeSeconds: 0.2 },
      });
      run(0.2);
      rt.teleport(at);
      input.tap({ selectSlot: 5 });
      run(BOMB.deploySeconds + 0.1);
      input.weaponHold = { attack: true };
      input.tap({ attackPressed: true });
      run(TICK);
      expect(huds.at(-1)?.round?.bomb).toMatchObject({ carried: true, onSite: id });
      const s = run(BOMB.plantSeconds);
      expect(s.bomb).toMatchObject({ status: 'planted', siteId: id });
      expect(s.bomb!.position!.y).toBeLessThan(0.05);
      rt.dispose();
    }
  });
});

/** Collects every sound from now on: call the returned function after running to get all heard so far. */
const listen = (rt: GameRuntime) => {
  const heard: SoundEvent[] = [];
  let seq = rt.soundsSince(Infinity, () => {}); // the newest seq: skip what came before
  return () => {
    seq = rt.soundsSince(seq, (e) => heard.push(e));
    return heard;
  };
};
const of = <K extends SoundKind>(events: readonly SoundEvent[], kind: K) =>
  events.filter((e): e is Extract<SoundEvent, { kind: K }> => e.kind === kind);
const kinds = (events: readonly SoundEvent[]) => events.map((e) => e.kind);

describe('GameRuntime: sounds (TASK 016, D-041, real Rapier physics)', () => {
  const A = DEFAULT_AUDIO_CONFIG;

  it('footsteps: silence standing; walking, one per stride on the sand (the first after half a stride), in the head', async () => {
    const { rt, input, run } = await setup();
    const heard = listen(rt);
    run(1);
    expect(heard()).toEqual([]);
    const start = rt.getDebugSnapshot().position;
    input.hold = { forward: 1 };
    const s = run(2);
    const walked = Math.hypot(s.position.x - start.x, s.position.z - start.z);
    const steps = of(heard(), 'footstep');
    const expected = Math.floor((walked - A.strideMeters / 2) / A.strideMeters) + 1;
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(Math.abs(steps.length - expected)).toBeLessThanOrEqual(1); // the speed ramps up at the start
    expect(steps.every((e) => e.surface === 'sand' && e.position === null)).toBe(true);
    expect(steps.at(-1)!.loudness).toBeCloseTo(horizontalLength(s.velocity) / DEFAULT_MOVEMENT_CONFIG.runSpeed, 2);
    expect(kinds(heard()).every((k) => k === 'footstep')).toBe(true);
  });

  it('sprinting steps come faster and louder; crouching makes none; the concrete pad sounds like concrete', async () => {
    const perSecond = async (hold: Partial<MovementInput>, at?: Vec3, audio = A) => {
      const { rt, input, run } = await setup(undefined, { audio });
      if (at) {
        rt.teleport(at);
        run(0.2);
      }
      const heard = listen(rt);
      input.hold = { ...hold, forward: 1 };
      run(0.5); // up to speed
      const before = of(heard(), 'footstep').length;
      run(1.5);
      const steps = of(heard(), 'footstep').slice(before);
      rt.dispose();
      return { rate: steps.length / 1.5, steps };
    };
    const walk = await perSecond({});
    const sprint = await perSecond({ sprint: true });
    const crouch = await perSecond({ crouch: true });
    // Crouching is silent by stance, not only by being slower than `footstepMinSpeed`.
    const crouchLowLimit = await perSecond({ crouch: true }, undefined, { ...A, footstepMinSpeed: 0.5 });
    const slowWalk = await perSecond({}, undefined, { ...A, footstepMinSpeed: 0.5 });
    const pad = await perSecond({}, { x: 0, y: 0.1, z: 4.5 });
    expect(sprint.rate).toBeGreaterThan(walk.rate);
    expect(sprint.steps.at(-1)!.loudness).toBeGreaterThan(walk.steps.at(-1)!.loudness + 0.2);
    expect(crouch.steps).toEqual([]);
    expect(crouchLowLimit.steps).toEqual([]);
    expect(slowWalk.steps.length).toBeGreaterThan(0);
    expect(pad.steps.length).toBeGreaterThan(0);
    expect(pad.steps.every((e) => e.surface === 'concrete')).toBe(true);
  });

  it('a jump and its landing, nothing in the air', async () => {
    const { rt, input, run } = await setup();
    const heard = listen(rt);
    input.pressJump();
    run(1.5);
    expect(kinds(heard())).toEqual(['jump', 'land']);
    expect(of(heard(), 'land')[0]).toMatchObject({ surface: 'sand', position: null });
    expect(of(heard(), 'land')[0]!.loudness).toBeGreaterThan(0.5);
  });

  it('shots: the report of the drawn gun, the bullet hitting the wall where it hits; on a target the hit, armored on a helmet', async () => {
    const { rt, input, run } = await setup();
    const heard = listen(rt);
    const wall = { x: 0, y: 1.5, z: L.southWallInnerZ };
    aimAt(rt, input, wall);
    input.tap({ attackPressed: true });
    run(0.2);
    const [shot, impact] = heard();
    expect(shot).toMatchObject({ kind: 'shot', weaponId: 'lochin_ar7', position: null });
    expect(impact).toMatchObject({ kind: 'impact', position: { z: expect.closeTo(L.southWallInnerZ, 1) } });
    expect(impact?.kind === 'impact' && impact.surface).toEqual(expect.any(String)); // the wall has a material
    // The middle target wears a helmet, the near one nothing.
    const heads = rt.getDebugConfig().targetHeads;
    for (const [id, armored] of [['target-mid', true], ['target-near', false]] as const) {
      rt.teleport({ x: 0, y: 0, z: -9 }); // in front of the cover wall
      run(0.6);
      aimAt(rt, input, heads[id]!);
      input.tap({ attackPressed: true });
      run(0.2);
      expect(of(heard(), 'hit').at(-1)).toMatchObject({ zone: 'head', armored, position: null });
    }
    expect(of(heard(), 'hit').at(-1)!.killed).toBe(true); // a bare head: one rifle bullet
  });

  it('reload start and end, the click of an empty gun, drawing, the knife swings', async () => {
    const weapons = { ...WEAPONS, qalqon_p9: { ...WEAPONS.qalqon_p9, magazineSize: 2, reserveAmmo: 2 } };
    const pistol = weapons.qalqon_p9;
    const { rt, input, run } = await setup(undefined, { loadout: ['qalqon_p9', 'tig_knife'], weapons });
    aimAt(rt, input, { x: 0, y: 1.5, z: L.southWallInnerZ }); // the wall behind the spawn, out of the knife's reach
    const heard = listen(rt);
    const pull = () => {
      input.tap({ attackPressed: true });
      run(pistol.fireIntervalSeconds + 0.05);
    };
    pull();
    pull(); // the magazine is empty
    pull(); // reloads from the reserve
    run(pistol.reloadSeconds);
    expect(rt.getDebugSnapshot().weapon).toMatchObject({ magazine: 2, reserve: 0 });
    pull();
    pull();
    pull(); // nothing left: a click
    pull(); // and again
    input.tap({ selectSlot: 3 });
    run(WEAPONS.tig_knife.deploySeconds + 0.05);
    input.tap({ attackPressed: true });
    run(0.6);
    input.tap({ attack2Pressed: true });
    run(1.2);
    expect(kinds(heard())).toEqual([
      ...['shot', 'impact', 'shot', 'impact', 'reload', 'reload', 'shot', 'impact', 'shot', 'impact'],
      ...['dryFire', 'dryFire', 'draw', 'swing', 'swing'],
    ]);
    expect(heard().filter((e) => e.kind === 'reload').map((e) => e.kind === 'reload' && e.phase)).toEqual(['start', 'end']);
    expect(of(heard(), 'draw')[0]!.weaponId).toBe('tig_knife');
    expect(of(heard(), 'swing').map((e) => e.heavy)).toEqual([false, true]);
  });

  it('the scope clicks when the player zooms, not when the bolt drops and returns it', async () => {
    const { rt, input, run } = await setup(undefined, { settings: { ...DEFAULT_USER_SETTINGS, trainingPrimary: 'burgut_sr1' } });
    const heard = listen(rt);
    run(WEAPONS.burgut_sr1.deploySeconds);
    input.tap({ attack2Pressed: true });
    run(0.1);
    expect(kinds(heard())).toEqual(['zoom']);
    aimAt(rt, input, { x: 0, y: 1.5, z: L.southWallInnerZ });
    input.tap({ attackPressed: true });
    run(WEAPONS.burgut_sr1.fireIntervalSeconds + 0.2); // bolt: the scope drops and comes back by itself
    expect(rt.getDebugSnapshot().weapon?.zoomLevel).toBe(1);
    expect(kinds(heard())).toEqual(['zoom', 'shot', 'impact']);
  });

  it('a grenade: the pin, the throw, bounces where it bounces, the blast where it goes off', async () => {
    const { rt, input, run } = await setup();
    const heard = listen(rt);
    input.tap({ selectSlot: 4 });
    run(WEAPONS.guldurak_he.deploySeconds + 0.05);
    input.weaponHold = { attack: true };
    run(0.1);
    input.weaponHold = {};
    run(3);
    expect(kinds(heard()).slice(0, 3)).toEqual(['draw', 'pin', 'throw']);
    const bounces = of(heard(), 'bounce');
    expect(bounces.length).toBeGreaterThan(0);
    expect(bounces.every((e) => e.position !== null && e.position.y < 1)).toBe(true);
    const blast = of(heard(), 'detonation');
    expect(blast).toHaveLength(1);
    const detonation = rt.getDetonations().events.at(-1)!;
    expect(blast[0]).toMatchObject({ effect: 'explosive', bomb: false, position: detonation.point });
    expect(blast[0]!.tick).toBeGreaterThan(bounces.at(-1)!.tick);
  });

  it('a quick click (pressed and released within one tick) still pulls the pin before the throw', async () => {
    const { rt, input, run } = await setup();
    input.tap({ selectSlot: 4 });
    run(WEAPONS.guldurak_he.deploySeconds + 0.05);
    const heard = listen(rt);
    input.tap({ attack2Pressed: true }); // the e2e browser and a fast finger: down and up between two ticks
    run(0.1);
    expect(rt.getDebugSnapshot().grenadesThrown).toBe(1);
    expect(kinds(heard())).toEqual(['pin', 'throw']);
  });

  it('the bomb: planting, then beeps at the bomb, faster and faster (the light with them), the blast, the round won', async () => {
    const BOMB = WEAPONS[ROUNDS_BOMB];
    const fuse = 10;
    const { rt, input, run } = await setup(undefined, { mode: 'rounds', rules: { ...TARGET_ROUNDS_RULES, freezeSeconds: 0.2, bombSeconds: fuse } });
    run(0.2);
    rt.teleport(L.bombsiteA);
    input.tap({ selectSlot: 5 });
    run(BOMB.deploySeconds + 0.1);
    const heard = listen(rt);
    input.weaponHold = { attack: true };
    run(BOMB.plantSeconds + 0.1);
    input.weaponHold = {};
    expect(kinds(heard())).toEqual(['plantStart', 'planted']);
    const at = rt.getDebugSnapshot().bomb!.position!;
    expect(of(heard(), 'planted')[0]!.position).toEqual(at);
    const pose = createBombPose();
    let lit = 0;
    for (let i = 0; i < Math.round((fuse + 0.5) / TICK); i++) {
      rt.tick();
      rt.getBombPose(pose);
      if (pose.fuseLeft === null) continue;
      expect(pose.beepAge).not.toBeNull();
      expect(pose.beepAge!).toBeLessThan(pose.beepPeriod + TICK);
      if (pose.beepAge! < pose.beepPeriod * 0.3) lit++;
    }
    const beeps = of(heard(), 'beep');
    expect(beeps.every((e) => e.position !== null && e.position.x === at.x && e.position.z === at.z)).toBe(true);
    const plantedTick = of(heard(), 'planted')[0]!.tick;
    const ticks = [plantedTick, ...beeps.map((e) => e.tick)];
    const gaps = ticks.slice(1).map((t, i) => t - ticks[i]!);
    const { slowSeconds, fastSeconds } = A.bombBeep;
    expect(gaps[0]! * TICK).toBeCloseTo(bombBeepPeriod(fuse - gaps[0]! * TICK, fuse), 1);
    expect(gaps[0]! * TICK).toBeLessThanOrEqual(slowSeconds + TICK);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeLessThanOrEqual(gaps[i - 1]!);
    expect(gaps.at(-1)! * TICK).toBeLessThan(fastSeconds + 0.05);
    expect(lit).toBeGreaterThan(0);
    expect(kinds(heard()).slice(-2)).toEqual(['roundEnd', 'detonation']);
    expect(of(heard(), 'roundEnd')[0]!.won).toBe(true);
    expect(of(heard(), 'detonation')[0]).toMatchObject({ effect: 'explosive', bomb: true, position: at });
  });

  it('round signals and the buy menu: start, live, buying, a refusal, the round lost on time, the match over', async () => {
    const rules = { ...TARGET_ROUNDS_RULES, freezeSeconds: 0.5, roundSeconds: 1, roundEndSeconds: 0.5, maxRounds: 1 };
    const { rt, input, run } = await setup(undefined, { mode: 'rounds', rules });
    const heard = listen(rt);
    rt.restartMatch();
    input.buyMenu();
    run(TICK);
    pressKeys(input, run, MENU.rifles, 1); // the rifle: $2700 of $1000 — refused (choosing a category is silent)
    input.buyMenu(); // back to the categories, silent too
    run(TICK);
    pressKeys(input, run, MENU.grenades, 1); // a grenade: bought
    input.buyMenu();
    run(rules.freezeSeconds + rules.roundSeconds + rules.roundEndSeconds);
    expect(kinds(heard())).toEqual(['roundStart', 'buyMenu', 'buyDenied', 'buy', 'buyMenu', 'roundLive', 'roundEnd', 'matchEnd']);
    expect(of(heard(), 'buyMenu').map((e) => e.open)).toEqual([true, false]);
    expect(of(heard(), 'roundEnd')[0]!.won).toBe(false); // time ran out: the defenders win
    expect(of(heard(), 'matchEnd')[0]!.won).toBe(false);
  });

  it('the browser reads the sounds once a frame from a ring buffer: in order, the newest seq back, a long stall loses the oldest', async () => {
    const audio = { ...A, soundBuffer: 16 };
    const { rt, input, run } = await setup(undefined, { audio });
    aimAt(rt, input, { x: 0, y: 1.5, z: L.southWallInnerZ });
    input.weaponHold = { attack: true };
    run(2); // 20 shots and 20 impacts
    input.weaponHold = {};
    const total = Object.values(rt.getDebugSnapshot().sounds).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(40);
    const seen: number[] = [];
    expect(rt.soundsSince(0, (e) => seen.push(e.seq))).toBe(total);
    expect(seen).toEqual(Array.from({ length: 16 }, (_, i) => total - 15 + i));
    const again: number[] = [];
    expect(rt.soundsSince(total, (e) => again.push(e.seq))).toBe(total);
    expect(again).toEqual([]);
    expect(rt.getDebugSnapshot().sounds).toMatchObject({ shot: total / 2, impact: total / 2 });
  });
});

describe('GameRuntime: shotgun pellets and burst fire (TASK 017, D-042, real Rapier physics)', () => {
  const SHOTGUN = WEAPONS.tofon_d12;
  const BURST = WEAPONS.uchqun_p3;
  const near = target('target-near').position;
  /** The shotgun in hand, 2 m in front of the unarmored near target. */
  const shotgunAt = async (extra: Partial<GameRuntimeOptions> = {}) => {
    const t = await setup(undefined, { loadout: ['tofon_d12', 'qalqon_p9', 'tig_knife'], ...extra });
    t.rt.teleport({ x: near.x, y: 0, z: near.z + 2 });
    t.run(SHOTGUN.deploySeconds + 0.1);
    return t;
  };

  it('one shell is one shot to the player: every pellet leaves a mark and does damage, the target hears about it once', async () => {
    const events: TargetHitEvent[] = [];
    const weak = { ...SHOTGUN, damage: 5 }; // no kill: the summed damage can be checked against the target's health
    const { rt, input, run } = await shotgunAt({ onTargetHit: (e) => events.push(e), weapons: { ...WEAPONS, tofon_d12: weak } });
    aimAt(rt, input, zoneCenter('target-near', 'chest'));
    const heard = listen(rt);
    const before = rt.getDebugSnapshot();
    input.tap({ attackPressed: true });
    const s = run(TICK);
    expect(s.shotsFired).toBe(before.shotsFired + 1);
    expect(s.weapon?.magazine).toBe(SHOTGUN.magazineSize - 1);
    expect(s.impacts - before.impacts).toBe(SHOTGUN.pellets); // a mark for every pellet
    expect(s.targetHits).toEqual({ 'target-near': 1 });
    expect(events).toHaveLength(1);
    const e = events[0]!;
    expect(e.killed).toBe(false);
    expect(e.damage).toBe(100 - s.targets['target-near']!.health); // the sum of what every pellet did
    expect(e.damage).toBeGreaterThan(weak.damage * DEFAULT_COMBAT_CONFIG.zoneMultipliers.head); // more than any one pellet can do
    expect(e.health).toBe(s.targets['target-near']!.health);
    expect(rt.getHudSnapshot().lastHitDamage).toBe(e.damage);
    expect(kinds(heard())).toEqual(['shot', 'hit']); // one shot sound, one confirmation
  });

  it('a shell that kills: the kill feed once, the confirmation once, the other pellets pass through the body', async () => {
    const events: TargetHitEvent[] = [];
    const kills: KillEvent[] = [];
    const { rt, input, run } = await shotgunAt({ onTargetHit: (e) => events.push(e), onKill: (k) => kills.push(k) });
    aimAt(rt, input, zoneCenter('target-near', 'chest'));
    const heard = listen(rt);
    input.tap({ attackPressed: true });
    const s = run(TICK);
    expect(s.targets['target-near']).toMatchObject({ health: 0, alive: false });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ targetId: 'target-near', killed: true, damage: 100, health: 0 });
    expect(kills).toHaveLength(1);
    expect(kills[0]).toMatchObject({ victimId: 'target-near', weaponId: 'tofon_d12', weaponName: SHOTGUN.name, headshot: false });
    expect(of(heard(), 'hit')).toEqual([expect.objectContaining({ killed: true, zone: events[0]!.zone })]);
    expect(of(heard(), 'shot')).toHaveLength(1);
  });

  it('pellets into the ground: a mark each, one impact sound for the shell', async () => {
    const { rt, input, run } = await shotgunAt();
    aimAt(rt, input, { x: near.x, y: 0, z: near.z + 0.8 }); // the sand in front of the target
    const heard = listen(rt);
    const before = rt.getDebugSnapshot().impacts;
    input.tap({ attackPressed: true });
    const s = run(TICK);
    expect(s.impacts - before).toBe(SHOTGUN.pellets);
    expect(s.targetHits).toEqual({});
    expect(of(heard(), 'impact')).toEqual([expect.objectContaining({ surface: 'sand' })]);
  });

  it('a burst pistol: one press fires the whole burst, each shot heard and counted; the HUD shows ×3', async () => {
    let hud: HudSnapshot | null = null;
    const { rt, input, run } = await setup((h) => (hud = h), { loadout: ['lochin_ar7', 'uchqun_p3', 'tig_knife'] });
    rt.update(0.2);
    expect(hud).toMatchObject({ weaponName: WEAPONS.lochin_ar7.name, burstShots: null }); // automatic: no mark
    input.tap({ selectSlot: 2 });
    run(BURST.deploySeconds + 0.1);
    rt.update(0.2);
    expect(hud).toMatchObject({ weaponName: BURST.name, burstShots: BURST.burst!.shots });
    const heard = listen(rt);
    const before = rt.getDebugSnapshot().shotsFired;
    input.tap({ attackPressed: true });
    expect(run(TICK).shotsFired).toBe(before + 1); // the first at once
    const s = run(BURST.burst!.intervalSeconds * (BURST.burst!.shots - 1) + 2 * TICK); // the button is up already
    expect(s.shotsFired).toBe(before + BURST.burst!.shots);
    expect(s.weapon?.magazine).toBe(BURST.magazineSize - BURST.burst!.shots);
    expect(of(heard(), 'shot')).toHaveLength(BURST.burst!.shots);
    expect(run(BURST.fireIntervalSeconds).shotsFired).toBe(before + BURST.burst!.shots); // nothing more without a press
  });
});

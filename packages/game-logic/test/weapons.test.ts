import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  EMPTY_WEAPON_INPUT,
  TRAINING_LOADOUT,
  WEAPONS,
  degToRad,
  type BulletHit,
  type HitZone,
  type HitscanWorld,
  type Vec3,
  type WeaponInput,
} from '@tactical/shared';
import {
  activeWeaponId,
  createWeaponsState,
  damageAtDistance,
  inaccuracyFor,
  resolveShot,
  stepWeapons,
  viewDirection,
  weaponSpeedScale,
  type AimState,
  type ShotRequest,
  type WeaponsState,
} from '../src/index.ts';

const DT = 1 / DEFAULT_PHYSICS_CONFIG.tickRate;
const ctx = { weapons: WEAPONS, movement: DEFAULT_MOVEMENT_CONFIG, seed: 12345 };
const RIFLE = WEAPONS.lochin_ar7;
const PISTOL = WEAPONS.qalqon_p9;

const aim: AimState = { eye: { x: 0, y: 1.62, z: 0 }, yaw: 0, pitch: 0, horizontalSpeed: 0, grounded: true, crouched: false };
const input = (o: Partial<WeaponInput> = {}): WeaponInput => ({ ...EMPTY_WEAPON_INPUT, ...o });
const fresh = (): WeaponsState => createWeaponsState(TRAINING_LOADOUT, WEAPONS);

/** Runs `seconds` of ticks; returns the final state and every shot fired. */
const run = (
  state: WeaponsState,
  seconds: number,
  inputFor: (tick: number) => WeaponInput,
  a: AimState = aim,
): { state: WeaponsState; shots: ShotRequest[]; shotTicks: number[] } => {
  let s = state;
  const shots: ShotRequest[] = [];
  const shotTicks: number[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const r = stepWeapons(s, inputFor(i), a, ctx, DT);
    s = r.state;
    for (const shot of r.shots) {
      shots.push(shot);
      shotTicks.push(i);
    }
  }
  return { state: s, shots, shotTicks };
};

const ammoOf = (s: WeaponsState) => s.ammo[activeWeaponId(s)!]!;
const angleBetween = (a: Vec3, b: Vec3) => Math.acos(Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));

describe('createWeaponsState', () => {
  it('puts the loadout in its slots with full ammo; the rifle (slot 1) is active and ready', () => {
    const s = fresh();
    expect(s.slots[1]).toBe('lochin_ar7');
    expect(s.slots[2]).toBe('qalqon_p9');
    expect(activeWeaponId(s)).toBe('lochin_ar7');
    expect(ammoOf(s)).toEqual({ magazine: 30, reserve: 90 });
    expect(s.deployRemaining).toBe(0);
    expect(weaponSpeedScale(s, WEAPONS)).toBe(RIFLE.moveSpeedMultiplier);
  });

  it('rejects two weapons in the same slot', () => {
    expect(() => createWeaponsState(['lochin_ar7', 'lochin_ar7'], WEAPONS)).toThrow(/slot 1/);
  });
});

describe('stepWeapons — firing', () => {
  it('automatic: holding the trigger for 1 s fires exactly 10 shots (600 rpm), evenly spaced', () => {
    const { state, shots, shotTicks } = run(fresh(), 1, (t) => input({ attack: true, attackPressed: t === 0 }));
    expect(shots).toHaveLength(10);
    expect(ammoOf(state).magazine).toBe(20);
    const gaps = shotTicks.slice(1).map((t, i) => t - shotTicks[i]!);
    for (const gap of gaps) expect(gap === 6 || gap === 7).toBe(true); // 0.1 s = 6.4 ticks
  });

  it('automatic: a click shorter than one tick still fires once', () => {
    const { shots } = run(fresh(), 0.5, (t) => input({ attackPressed: t === 0 }));
    expect(shots).toHaveLength(1);
  });

  it('semi-automatic: holding fires once; clicking every tick is capped by the fire interval', () => {
    const pistol = stepWeapons(fresh(), input({ selectSlot: 2 }), aim, ctx, DT).state;
    const ready = run(pistol, PISTOL.deploySeconds + 0.05, () => input()).state;
    expect(run(ready, 1, (t) => input({ attack: true, attackPressed: t === 0 })).shots).toHaveLength(1);
    const spam = run(ready, 1, () => input({ attack: true, attackPressed: true }));
    expect(spam.shots).toHaveLength(Math.ceil(1 / PISTOL.fireIntervalSeconds)); // 0, 0.16 … 0.96 s → 7
  });

  it('the first shot standing still goes where the crosshair points (within the base cone)', () => {
    const { shots } = run(fresh(), DT, () => input({ attackPressed: true }));
    const angle = angleBetween(shots[0]!.direction, viewDirection(0, 0));
    expect(angle).toBeLessThanOrEqual(degToRad(RIFLE.spread.baseDeg) + 1e-9);
    expect(shots[0]!.origin).toEqual(aim.eye);
    expect(shots[0]!.damage).toBe(RIFLE.damage);
  });

  it('spread is deterministic for a seed and differs between seeds', () => {
    const fire = (seed: number) =>
      stepWeapons(fresh(), input({ attackPressed: true }), { ...aim, grounded: false }, { ...ctx, seed }, DT).shots[0]!.direction;
    expect(fire(7)).toEqual(fire(7));
    expect(fire(7)).not.toEqual(fire(8));
  });

  it('inaccuracy grows with speed and in the air, shrinks when crouched', () => {
    const still = inaccuracyFor(RIFLE, aim, DEFAULT_MOVEMENT_CONFIG);
    const running = inaccuracyFor(RIFLE, { ...aim, horizontalSpeed: DEFAULT_MOVEMENT_CONFIG.runSpeed }, DEFAULT_MOVEMENT_CONFIG);
    const air = inaccuracyFor(RIFLE, { ...aim, grounded: false }, DEFAULT_MOVEMENT_CONFIG);
    const crouched = inaccuracyFor(RIFLE, { ...aim, crouched: true }, DEFAULT_MOVEMENT_CONFIG);
    expect(still).toBeCloseTo(degToRad(RIFLE.spread.baseDeg));
    expect(running).toBeCloseTo(degToRad(RIFLE.spread.baseDeg + RIFLE.spread.movingDeg));
    expect(air).toBeGreaterThan(running);
    expect(crouched).toBeCloseTo(still * RIFLE.spread.crouchMultiplier);
  });

  it('every shot of a spray stays inside the cone around the recoil-adjusted aim', () => {
    const moving = { ...aim, horizontalSpeed: 3 };
    let s = fresh();
    for (let i = 0; i < 64; i++) {
      const before = s.recoil;
      const r = stepWeapons(s, input({ attack: true, attackPressed: i === 0 }), moving, ctx, DT);
      for (const shot of r.shots) {
        const centre = viewDirection(moving.yaw + before.yaw, moving.pitch + before.pitch);
        expect(angleBetween(shot.direction, centre)).toBeLessThanOrEqual(inaccuracyFor(RIFLE, moving, DEFAULT_MOVEMENT_CONFIG) * 1.0001);
      }
      s = r.state;
    }
  });
});

describe('stepWeapons — recoil', () => {
  it('a spray climbs (pattern), stays within the limits and recovers after release', () => {
    const spray = run(fresh(), 1, (t) => input({ attack: true, attackPressed: t === 0 }));
    const r = spray.state.recoil;
    const firstNine = RIFLE.recoil.pattern.slice(0, 9).reduce((sum, [up]) => sum + up, 0);
    expect(r.pitch).toBeGreaterThan(degToRad(Math.min(firstNine, RIFLE.recoil.maxPitchDeg)) * 0.99);
    expect(r.pitch).toBeLessThanOrEqual(degToRad(RIFLE.recoil.maxPitchDeg) + 1e-12);
    expect(Math.abs(r.yaw)).toBeLessThanOrEqual(degToRad(RIFLE.recoil.maxYawDeg) + 1e-12);
    // Later shots follow the recoil upwards.
    expect(spray.shots[9]!.direction.y).toBeGreaterThan(spray.shots[0]!.direction.y);
    const seconds = Math.hypot(r.pitch, r.yaw) / degToRad(RIFLE.recoil.recoveryDegPerSecond) + 0.05;
    const after = run(spray.state, seconds, () => input()).state;
    expect(after.recoil).toEqual({ pitch: 0, yaw: 0 });
    expect(after.burstShots).toBe(0);
  });

  it('the recoil pattern loops from `loopFrom` after its end (the 30-round magazine is longer)', () => {
    const { shots, state } = run(fresh(), 3.2, (t) => input({ attack: true, attackPressed: t === 0 }));
    expect(shots).toHaveLength(30);
    expect(ammoOf(state)).toEqual({ magazine: 0, reserve: 90 });
    expect(state.burstShots).toBe(30);
  });
});

describe('stepWeapons — ammo and reload', () => {
  it('an empty magazine does not fire; pressing fire starts the reload', () => {
    const empty = run(fresh(), 3.2, (t) => input({ attack: true, attackPressed: t === 0 })).state;
    const press = stepWeapons(empty, input({ attack: true, attackPressed: true }), aim, ctx, DT);
    expect(press.shots).toHaveLength(0);
    expect(press.state.reloadRemaining).toBe(RIFLE.reloadSeconds);
  });

  it('reload takes reloadSeconds and moves ammo from the reserve; cannot fire meanwhile', () => {
    const fired = run(fresh(), 0.5, (t) => input({ attack: true, attackPressed: t === 0 })).state;
    expect(ammoOf(fired).magazine).toBe(25);
    const started = stepWeapons(fired, input({ reloadPressed: true }), aim, ctx, DT).state;
    const during = run(started, RIFLE.reloadSeconds - 0.1, () => input({ attack: true }));
    expect(during.shots).toHaveLength(0);
    expect(ammoOf(during.state).magazine).toBe(25);
    const done = run(during.state, 0.2, () => input()).state;
    expect(ammoOf(done)).toEqual({ magazine: 30, reserve: 85 });
    expect(done.reloadRemaining).toBe(0);
  });

  it('a partial reserve fills only what it can; no reload with a full magazine or an empty reserve', () => {
    const low: WeaponsState = { ...fresh(), ammo: { ...fresh().ammo, lochin_ar7: { magazine: 10, reserve: 4 } } };
    const started = stepWeapons(low, input({ reloadPressed: true }), aim, ctx, DT).state;
    const done = run(started, RIFLE.reloadSeconds + 0.05, () => input()).state;
    expect(ammoOf(done)).toEqual({ magazine: 14, reserve: 0 });
    expect(stepWeapons(done, input({ reloadPressed: true }), aim, ctx, DT).state.reloadRemaining).toBe(0);
    expect(stepWeapons(fresh(), input({ reloadPressed: true }), aim, ctx, DT).state.reloadRemaining).toBe(0);
  });
});

describe('stepWeapons — switching', () => {
  it('switching draws the weapon (deploy time), cancels a reload and keeps each weapon’s ammo', () => {
    const fired = run(fresh(), 0.25, (t) => input({ attack: true, attackPressed: t === 0 })).state;
    const reloading = stepWeapons(fired, input({ reloadPressed: true }), aim, ctx, DT).state;
    const pistol = stepWeapons(reloading, input({ selectSlot: 2 }), aim, ctx, DT).state;
    expect(activeWeaponId(pistol)).toBe('qalqon_p9');
    expect(pistol.reloadRemaining).toBe(0);
    expect(pistol.deployRemaining).toBeCloseTo(PISTOL.deploySeconds);
    expect(run(pistol, PISTOL.deploySeconds - 0.05, () => input({ attackPressed: true })).shots).toHaveLength(0);
    const back = stepWeapons(pistol, input({ lastWeaponPressed: true }), aim, ctx, DT).state;
    expect(activeWeaponId(back)).toBe('lochin_ar7');
    expect(ammoOf(back).magazine).toBe(27); // the cancelled reload did not refill
  });

  it('selecting an empty slot or the active one changes nothing', () => {
    const s = fresh();
    for (const slot of [1, 3, 5] as const) {
      const r = stepWeapons(s, input({ selectSlot: slot }), aim, ctx, DT).state;
      expect(r.active).toBe(1);
      expect(r.deployRemaining).toBe(0);
    }
  });
});

describe('resolveShot', () => {
  const shot: ShotRequest = {
    weaponId: 'lochin_ar7',
    origin: { x: 0, y: 1.6, z: 0 },
    direction: { x: 0, y: 0, z: -1 },
    damage: 32,
    armorPenetration: 0.77,
    falloffPer10m: 0.97,
    rangeMeters: 150,
    shotIndex: 0,
  };
  const worldReturning = (hit: BulletHit | null) => {
    const calls: { max: number; ignore: string | undefined }[] = [];
    const world: HitscanWorld = { castBullet: (_o, _d, max, ignore) => (calls.push({ max, ignore }), hit) };
    return { world, calls };
  };
  const targetHit = (zone: HitZone, distance = 20): BulletHit => ({
    point: { x: 0, y: 1.6, z: -distance },
    normal: { x: 0, y: 0, z: 1 },
    distance,
    surface: null,
    targetId: 'dummy',
    zone,
  });

  it('a target hit deals damage with distance falloff; the weapon range limits the ray', () => {
    const { world, calls } = worldReturning(targetHit('chest'));
    expect(resolveShot(shot, world).damage).toBeCloseTo(32 * 0.97 ** 2, 9);
    expect(calls).toEqual([{ max: 150, ignore: undefined }]);
  });

  it('the hit zone scales the damage (head ×4, stomach ×1.25, legs ×0.75)', () => {
    const base = damageAtDistance(32, 0.97, 20);
    const m = DEFAULT_COMBAT_CONFIG.zoneMultipliers;
    for (const zone of ['head', 'chest', 'stomach', 'legs'] as const) {
      expect(resolveShot(shot, worldReturning(targetHit(zone)).world).damage, zone).toBeCloseTo(base * m[zone], 9);
    }
    const custom = { ...DEFAULT_COMBAT_CONFIG, zoneMultipliers: { ...m, head: 2 } };
    expect(resolveShot(shot, worldReturning(targetHit('head')).world, { combat: custom }).damage).toBeCloseTo(base * 2, 9);
  });

  it("passes the shooter's id so the bullet ignores the shooter's own hitboxes", () => {
    const { world, calls } = worldReturning(null);
    resolveShot(shot, world, { ignoreTargetId: 'player' });
    expect(calls[0]?.ignore).toBe('player');
  });

  it('world geometry and misses deal no damage', () => {
    const wall: BulletHit = { point: shot.origin, normal: shot.direction, distance: 3, surface: 'concrete', targetId: null, zone: null };
    expect(resolveShot(shot, worldReturning(wall).world).damage).toBe(0);
    expect(resolveShot(shot, worldReturning(null).world)).toMatchObject({ hit: null, damage: 0 });
  });

  it('damageAtDistance: full damage up close, exponential falloff with distance', () => {
    expect(damageAtDistance(32, 0.97, 0)).toBe(32);
    expect(damageAtDistance(32, 0.97, -5)).toBe(32);
    expect(damageAtDistance(32, 0.5, 20)).toBeCloseTo(8, 9);
  });

  it('shots carry the weapon armor penetration', () => {
    const { shots } = stepWeapons(fresh(), input({ attackPressed: true }), aim, ctx, DT);
    expect(shots[0]?.armorPenetration).toBe(RIFLE.armorPenetration);
  });
});

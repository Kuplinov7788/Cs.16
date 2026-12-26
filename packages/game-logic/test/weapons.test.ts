import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COMBAT_CONFIG,
  DEFAULT_MOVEMENT_CONFIG,
  DEFAULT_PHYSICS_CONFIG,
  EMPTY_WEAPON_INPUT,
  ROUNDS_BOMB,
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
  explosionDamageAt,
  flashAmount,
  giveWeapon,
  removeWeapon,
  grenadeDetonates,
  refillGrenade,
  resolveStrike,
  scopeFovDeg,
  selectedGrenadeCount,
  smokeRadiusAt,
  stepWeapons,
  viewDirection,
  weaponSpeedScale,
  type AimState,
  type MeleeStrike,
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
    for (const slot of [1, 5] as const) {
      const r = stepWeapons(s, input({ selectSlot: slot }), aim, ctx, DT).state;
      expect(r.active).toBe(1);
      expect(r.deployRemaining).toBe(0);
    }
  });
});

describe('shotgun pellets and burst fire (D-042)', () => {
  const SHOTGUN = WEAPONS.tofon_d12;
  const BURST = WEAPONS.uchqun_p3;
  const armed = (): WeaponsState => createWeaponsState(['tofon_d12', 'uchqun_p3', 'tig_knife'], WEAPONS);
  const withPistol = (): WeaponsState => ({ ...armed(), active: 2 });
  const press = input({ attack: true, attackPressed: true });
  const view = viewDirection(aim.yaw, aim.pitch);

  it('one press of the shotgun fires one shell: its pellets share the shot index, each with its own number', () => {
    const r = stepWeapons(armed(), press, aim, ctx, DT);
    expect(r.shots.length).toBe(SHOTGUN.pellets);
    expect(r.shots.map((s) => s.pellet)).toEqual([...Array(SHOTGUN.pellets).keys()]);
    expect(new Set(r.shots.map((s) => s.shotIndex))).toEqual(new Set([0]));
    for (const s of r.shots) expect(s.damage).toBe(SHOTGUN.damage);
    expect(r.state.ammo.tofon_d12!.magazine).toBe(SHOTGUN.magazineSize - 1);
    expect(r.state.shotCounter).toBe(1);
    // Holding the trigger does not pump the next shell: semi-automatic.
    expect(run(r.state, 1, () => input({ attack: true })).shots.length).toBe(0);
  });

  it('the pellets scatter inside the cone around the view, differently from each other, the same for the same seed', () => {
    const shots = stepWeapons(armed(), press, aim, ctx, DT).shots;
    const limit = inaccuracyFor(SHOTGUN, aim, DEFAULT_MOVEMENT_CONFIG) + degToRad(SHOTGUN.pelletSpreadDeg) + 1e-9;
    const angles = shots.map((s) => angleBetween(s.direction, view));
    for (const a of angles) expect(a).toBeLessThanOrEqual(limit);
    // They really spread: the widest pellet is well outside the single-bullet cone.
    expect(Math.max(...angles)).toBeGreaterThan(degToRad(SHOTGUN.pelletSpreadDeg) / 2);
    const keys = new Set(shots.map((s) => `${s.direction.x.toFixed(6)},${s.direction.y.toFixed(6)}`));
    expect(keys.size).toBe(shots.length);
    const again = stepWeapons(armed(), press, aim, ctx, DT).shots;
    expect(again.map((s) => s.direction)).toEqual(shots.map((s) => s.direction));
    const other = stepWeapons(armed(), press, aim, { ...ctx, seed: 777 }, DT).shots;
    expect(other.map((s) => s.direction)).not.toEqual(shots.map((s) => s.direction));
  });

  it('each pellet has its own distance and direction from the shell centre (a filled disc, not a ring or a line)', () => {
    // Without the shot's own inaccuracy the shell centre is the view itself (yaw 0, pitch 0: right +X, up +Y).
    const exact = { ...ctx, weapons: { ...WEAPONS, tofon_d12: { ...SHOTGUN, spread: { ...SHOTGUN.spread, baseDeg: 0 } } } };
    const shots = stepWeapons(armed(), press, aim, exact, DT).shots;
    const radii = shots.map((s) => angleBetween(s.direction, view));
    const turns = shots.map((s) => Math.atan2(s.direction.y, s.direction.x));
    for (const r of radii) expect(r).toBeLessThanOrEqual(degToRad(SHOTGUN.pelletSpreadDeg) + 1e-9);
    expect(new Set(radii.map((r) => r.toFixed(5))).size).toBe(shots.length);
    expect(new Set(turns.map((t) => t.toFixed(5))).size).toBe(shots.length);
  });

  it('single-bullet weapons are untouched: one shot per round, pellet 0', () => {
    const r = stepWeapons(fresh(), press, aim, ctx, DT);
    expect(r.shots.length).toBe(1);
    expect(r.shots[0]!.pellet).toBe(0);
  });

  it('burst: one press fires the whole burst at its interval even after letting go, then waits for the next press', () => {
    let tick = 0;
    const r = run(withPistol(), 1.5, (i) => (tick = i) === 0 ? press : EMPTY_WEAPON_INPUT);
    expect(tick).toBeGreaterThan(0);
    expect(r.shots.length).toBe(BURST.burst.shots);
    const gaps = r.shotTicks.slice(1).map((t, i) => (t - r.shotTicks[i]!) * DT);
    for (const g of gaps) expect(Math.abs(g - BURST.burst.intervalSeconds)).toBeLessThan(DT);
    expect(r.state.ammo.uchqun_p3!.magazine).toBe(BURST.magazineSize - BURST.burst.shots);
    expect(r.state.burstQueue).toBe(0);
  });

  it('holding the trigger is one burst; clicking all the time is held back by the pause between bursts', () => {
    expect(run(withPistol(), 1.5, (i) => (i === 0 ? press : input({ attack: true }))).shots.length).toBe(BURST.burst.shots);
    const spam = run(withPistol(), 1, () => press);
    const cycle = (BURST.burst.shots - 1) * BURST.burst.intervalSeconds + BURST.fireIntervalSeconds;
    expect(spam.shots.length).toBe(BURST.burst.shots * Math.ceil(1 / cycle));
    const pause = (spam.shotTicks[BURST.burst.shots]! - spam.shotTicks[BURST.burst.shots - 1]!) * DT;
    expect(Math.abs(pause - BURST.fireIntervalSeconds)).toBeLessThan(DT); // whole ticks, the fraction carried over
  });

  it('switching away, reloading or running dry ends the burst', () => {
    const started = stepWeapons(withPistol(), press, aim, ctx, DT).state;
    expect(started.burstQueue).toBe(BURST.burst.shots - 1);
    const switched = run(started, 1, (i) => (i === 0 ? input({ selectSlot: 1 }) : i === 70 ? input({ selectSlot: 2 }) : EMPTY_WEAPON_INPUT));
    expect(switched.shots.length).toBe(0);
    expect(switched.state.ammo.uchqun_p3!.magazine).toBe(BURST.magazineSize - 1);
    const reloaded = run(started, 0.3, (i) => (i === 0 ? input({ reloadPressed: true }) : EMPTY_WEAPON_INPUT));
    expect(reloaded.shots.length).toBe(0);
    expect(reloaded.state.burstQueue).toBe(0);
    const almostEmpty = { ...withPistol(), ammo: { ...withPistol().ammo, uchqun_p3: { magazine: 2, reserve: 0 } } };
    const dry = run(almostEmpty, 1, (i) => (i === 0 ? press : EMPTY_WEAPON_INPUT));
    expect(dry.shots.length).toBe(2);
    expect(dry.state.burstQueue).toBe(0);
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
    pellet: 0,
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

const SNIPER = WEAPONS.burgut_sr1;
const KNIFE = WEAPONS.tig_knife;
const sniperState = (): WeaponsState => createWeaponsState(['burgut_sr1', 'qalqon_p9', 'tig_knife'], WEAPONS);
const step = (s: WeaponsState, i: WeaponInput = input(), a: AimState = aim) => stepWeapons(s, i, a, ctx, DT);

describe('scope (TASK 008, D-030)', () => {
  it('the secondary button cycles unscoped → 40° → 15° → unscoped; the rifle has no scope', () => {
    let s = sniperState();
    const fovs: (number | null)[] = [scopeFovDeg(s, WEAPONS)];
    for (let i = 0; i < 3; i++) {
      s = step(s, input({ attack2Pressed: true, attack2: true })).state;
      fovs.push(scopeFovDeg(s, WEAPONS));
    }
    expect(fovs).toEqual([null, 40, 15, null]);
    const rifle = step(fresh(), input({ attack2Pressed: true })).state;
    expect(rifle.zoomLevel).toBe(0);
    expect(scopeFovDeg(rifle, WEAPONS)).toBeNull();
  });

  it('holding the button does not cycle; scoping waits for the draw and reload', () => {
    let s = sniperState();
    s = step(s, input({ attack2Pressed: true, attack2: true })).state;
    s = run(s, 0.5, () => input({ attack2: true })).state;
    expect(s.zoomLevel).toBe(1);
    const drawing = step(step(sniperState(), input({ selectSlot: 3 })).state, input({ selectSlot: 1 })).state;
    expect(drawing.deployRemaining).toBeGreaterThan(0);
    expect(step(drawing, input({ attack2Pressed: true })).state.zoomLevel).toBe(0);
  });

  it('scoped shots are accurate, unscoped ones get the penalty; scoping slows the player', () => {
    const def = SNIPER;
    expect(inaccuracyFor(def, aim, DEFAULT_MOVEMENT_CONFIG, true)).toBeCloseTo(degToRad(def.spread.baseDeg));
    expect(inaccuracyFor(def, aim, DEFAULT_MOVEMENT_CONFIG, false)).toBeCloseTo(
      degToRad(def.spread.baseDeg + def.scope.unscopedSpreadDeg),
    );
    // A weapon without a scope is not penalised.
    expect(inaccuracyFor(RIFLE, aim, DEFAULT_MOVEMENT_CONFIG, false)).toBeCloseTo(degToRad(RIFLE.spread.baseDeg));
    const s = sniperState();
    expect(weaponSpeedScale(s, WEAPONS)).toBeCloseTo(def.moveSpeedMultiplier);
    const scoped = step(s, input({ attack2Pressed: true })).state;
    expect(weaponSpeedScale(scoped, WEAPONS)).toBeCloseTo(def.moveSpeedMultiplier * def.scope.scopedSpeedMultiplier);
  });

  it('bolt action: a scoped shot drops the scope until the next round is chambered, then it returns', () => {
    let s = step(sniperState(), input({ attack2Pressed: true })).state;
    s = step(s, input({ attack2Pressed: true })).state; // 15°
    const fired = step(s, input({ attack: true, attackPressed: true }));
    expect(fired.shots).toHaveLength(1);
    expect(fired.state.zoomLevel).toBe(0);
    expect(fired.state.rezoomLevel).toBe(2);
    const during = run(fired.state, SNIPER.fireIntervalSeconds - 0.1, () => input()).state;
    expect(during.zoomLevel).toBe(0);
    const after = run(during, 0.15, () => input()).state;
    expect(after.zoomLevel).toBe(2);
    expect(after.rezoomLevel).toBe(0);
  });

  it('a secondary press during the bolt cancels the return; the last round does not re-zoom', () => {
    let s = step(sniperState(), input({ attack2Pressed: true })).state;
    s = step(s, input({ attack: true, attackPressed: true })).state;
    s = step(s, input({ attack2Pressed: true })).state;
    expect(s.rezoomLevel).toBe(0);
    expect(run(s, SNIPER.fireIntervalSeconds, () => input()).state.zoomLevel).toBe(0);

    let last = step(sniperState(), input({ attack2Pressed: true })).state;
    last = { ...last, ammo: { ...last.ammo, burgut_sr1: { magazine: 1, reserve: 0 } } };
    last = step(last, input({ attack: true, attackPressed: true })).state;
    expect(run(last, SNIPER.fireIntervalSeconds + 0.1, () => input()).state.zoomLevel).toBe(0);
  });

  it('switching weapons and reloading drop the scope', () => {
    const scoped = step(sniperState(), input({ attack2Pressed: true })).state;
    const switched = step(scoped, input({ selectSlot: 2 })).state;
    expect(switched.zoomLevel).toBe(0);
    expect(step(switched, input({ lastWeaponPressed: true })).state.zoomLevel).toBe(0);
    const partial = { ...scoped, ammo: { ...scoped.ammo, burgut_sr1: { magazine: 3, reserve: 20 } } };
    const reloading = step(partial, input({ reloadPressed: true })).state;
    expect(reloading.reloadRemaining).toBeGreaterThan(0);
    expect(reloading.zoomLevel).toBe(0);
    expect(step(reloading, input({ attack2Pressed: true })).state.zoomLevel).toBe(0);
  });
});

describe('knife (TASK 008, D-030)', () => {
  const knifeState = (): WeaponsState => step(fresh(), input({ selectSlot: 3 })).state;
  const ready = () => run(knifeState(), KNIFE.deploySeconds + DT, () => input()).state;
  const strikesOf = (state: WeaponsState, seconds: number, inputFor: (tick: number) => WeaponInput) => {
    let s = state;
    const strikes: { tick: number; strike: MeleeStrike }[] = [];
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      const r = step(s, inputFor(i));
      s = r.state;
      expect(r.shots).toHaveLength(0);
      for (const strike of r.strikes) strikes.push({ tick: i, strike });
    }
    return { state: s, strikes };
  };

  it('is in slot 3 of the training loadout, has no ammo and does not slow the player', () => {
    const s = knifeState();
    expect(activeWeaponId(s)).toBe('tig_knife');
    expect(s.ammo.tig_knife).toBeUndefined();
    expect(weaponSpeedScale(s, WEAPONS)).toBe(1);
    expect(s.deployRemaining).toBeCloseTo(KNIFE.deploySeconds);
  });

  it('holding the primary button slashes at its interval along the view; nothing during the draw', () => {
    expect(strikesOf(knifeState(), KNIFE.deploySeconds - 0.05, () => input({ attack: true })).strikes).toHaveLength(0);
    const { strikes } = strikesOf(ready(), 1, () => input({ attack: true }));
    const every = Math.ceil(KNIFE.light.intervalSeconds / DT); // 0.45 s → 29 ticks
    expect(strikes.map((x) => x.tick)).toEqual([0, every, 2 * every]);
    const first = strikes[0]!.strike;
    expect(first).toMatchObject({ weaponId: 'tig_knife', damage: KNIFE.light.damage, rangeMeters: KNIFE.light.rangeMeters, heavy: false });
    expect(angleBetween(first.direction, viewDirection(aim.yaw, aim.pitch))).toBeLessThan(1e-9);
  });

  it('the secondary button stabs (heavy, slower); the primary wins when both are held', () => {
    const heavy = strikesOf(ready(), 1.5, () => input({ attack2: true }));
    expect(heavy.strikes[0]!.strike).toMatchObject({ damage: KNIFE.heavy.damage, rangeMeters: KNIFE.heavy.rangeMeters, heavy: true });
    expect(heavy.strikes[1]!.tick - heavy.strikes[0]!.tick).toBe(Math.ceil(KNIFE.heavy.intervalSeconds / DT));
    const both = step(ready(), input({ attack: true, attack2: true }));
    expect(both.strikes[0]!.heavy).toBe(false);
  });

  it('a strike hits only within reach, with fixed damage (no falloff, no zone multiplier)', () => {
    const strike = step(ready(), input({ attackPressed: true })).strikes[0]!;
    const calls: number[] = [];
    const hit: BulletHit = { point: { x: 0, y: 1.6, z: -1 }, normal: { x: 0, y: 0, z: 1 }, distance: 1, surface: null, targetId: 'dummy', zone: 'head' };
    const world: HitscanWorld = { castBullet: (_o, _d, max) => (calls.push(max), hit) };
    expect(resolveStrike(strike, world).damage).toBe(KNIFE.light.damage);
    expect(calls).toEqual([KNIFE.light.rangeMeters]);
    const wall: HitscanWorld = { castBullet: () => ({ ...hit, targetId: null, zone: null }) };
    expect(resolveStrike(strike, wall).damage).toBe(0);
    expect(resolveStrike(strike, { castBullet: () => null }).hit).toBeNull();
  });

  it('switching away and back to the knife restarts the draw', () => {
    const s = step(ready(), input({ selectSlot: 1 })).state;
    const back = step(run(s, 1, () => input()).state, input({ selectSlot: 3 })).state;
    expect(back.deployRemaining).toBeCloseTo(KNIFE.deploySeconds);
    expect(step(back, input({ attackPressed: true })).strikes).toHaveLength(0);
  });
});

describe('grenades (TASK 009, D-033)', () => {
  const HE = WEAPONS.guldurak_he;
  const FLASH = WEAPONS.chaqin_fb;
  const SMOKE = WEAPONS.tuman_sg;
  const ready = (state: WeaponsState, seconds = HE.deploySeconds + DT) => run(state, seconds, () => input()).state;
  const withGrenade = () => ready(step(fresh(), input({ selectSlot: 4 })).state);
  const throwsOf = (state: WeaponsState, inputs: WeaponInput[]) => {
    let s = state;
    const all: { tick: number; t: ReturnType<typeof stepWeapons>['throws'][number] }[] = [];
    inputs.forEach((i, tick) => {
      const r = step(s, i);
      s = r.state;
      for (const t of r.throws) all.push({ tick, t });
    });
    return { state: s, throws: all };
  };

  it('the training loadout carries each type in slot 4 with its maxCarry; slot 4 selects the first type', () => {
    const s = fresh();
    expect(s.grenades).toEqual({ guldurak_he: 1, chaqin_fb: 2, tuman_sg: 1 });
    expect(s.slots[4]).toBe('guldurak_he');
    const g = withGrenade();
    expect(activeWeaponId(g)).toBe('guldurak_he');
    expect(selectedGrenadeCount(g)).toBe(1);
    expect(weaponSpeedScale(g, WEAPONS)).toBe(HE.moveSpeedMultiplier);
  });

  it('pressing 4 again picks the next type (wrapping), each with its draw time', () => {
    let s = withGrenade();
    const order: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      s = step(s, input({ selectSlot: 4 })).state;
      order.push(activeWeaponId(s));
      expect(s.deployRemaining).toBeCloseTo(HE.deploySeconds);
      s = ready(s);
    }
    expect(order).toEqual(['chaqin_fb', 'tuman_sg', 'guldurak_he']);
  });

  it('the pin is pulled on press and the grenade leaves on release; holding keeps it in the hand', () => {
    const s = withGrenade();
    const held = Array.from({ length: 20 }, () => input({ attack: true }));
    const { state, throws } = throwsOf(s, [input({ attack: true, attackPressed: true }), ...held, input()]);
    expect(throws.map((x) => x.tick)).toEqual([21]);
    expect(throws[0]!.t).toMatchObject({ weaponId: 'guldurak_he', speed: HE.throwSpeed, lob: false, origin: aim.eye });
    const expected = viewDirection(aim.yaw, aim.pitch + degToRad(HE.throwPitchUpDeg));
    expect(angleBetween(throws[0]!.t.direction, expected)).toBeLessThan(1e-6); // acos near 1: ~1e-8 float noise
    expect(state.grenades.guldurak_he).toBe(0);
  });

  it('a click shorter than a tick still throws; secondary lobs; both buttons throw in between', () => {
    const click = throwsOf(withGrenade(), [input({ attackPressed: true })]);
    expect(click.throws.map((x) => x.tick)).toEqual([0]);
    const lob = throwsOf(withGrenade(), [input({ attack2: true, attack2Pressed: true }), input()]);
    expect(lob.throws[0]!.t).toMatchObject({ speed: HE.lobSpeed, lob: true });
    const both = throwsOf(withGrenade(), [input({ attack: true, attack2: true, attackPressed: true, attack2Pressed: true }), input()]);
    expect(both.throws[0]!.t.speed).toBeCloseTo((HE.throwSpeed + HE.lobSpeed) / 2);
  });

  it('no throw while drawing; switching away with the pin pulled keeps the grenade', () => {
    const drawing = step(fresh(), input({ selectSlot: 4 })).state;
    expect(throwsOf(drawing, [input({ attackPressed: true })]).throws).toHaveLength(0);
    const pulled = step(withGrenade(), input({ attack: true, attackPressed: true })).state;
    expect(pulled.grip).toBe(1);
    const away = step(pulled, input({ selectSlot: 1 })).state;
    expect(away.grip).toBe(0);
    expect(away.grenades.guldurak_he).toBe(1);
  });

  it('after the last one of a type the next type is drawn; with none left the previous weapon comes back', () => {
    let s = withGrenade(); // HE ×1, previous = rifle (slot 1)
    s = throwsOf(s, [input({ attackPressed: true })]).state;
    expect(activeWeaponId(s)).toBe('guldurak_he'); // the throw motion first
    s = run(s, HE.throwRecoverySeconds + DT, () => input()).state;
    expect(activeWeaponId(s)).toBe('chaqin_fb');
    for (let i = 0; i < 3; i++) {
      s = ready(s);
      s = throwsOf(s, [input({ attackPressed: true })]).state;
      s = run(s, HE.throwRecoverySeconds + DT, () => input()).state;
    }
    expect(s.grenades).toEqual({ guldurak_he: 0, chaqin_fb: 0, tuman_sg: 0 });
    expect(activeWeaponId(s)).toBe('lochin_ar7');
    expect(s.deployRemaining).toBeGreaterThan(0);
    // Slot 4 with nothing left does nothing.
    const none = step(ready(s, 1), input({ selectSlot: 4 })).state;
    expect(activeWeaponId(none)).toBe('lochin_ar7');
  });

  it('refillGrenade gives one back up to maxCarry and reselects it when nothing was selected', () => {
    let s = withGrenade();
    s = throwsOf(s, [input({ attackPressed: true })]).state;
    s = refillGrenade(s, 'guldurak_he', WEAPONS);
    expect(s.grenades.guldurak_he).toBe(1);
    expect(refillGrenade(s, 'guldurak_he', WEAPONS).grenades.guldurak_he).toBe(1); // already full
    expect(refillGrenade(s, 'lochin_ar7', WEAPONS)).toBe(s); // not a grenade
  });

  it('explosion damage falls linearly to 0 at the radius', () => {
    const e = HE.explosion;
    expect(explosionDamageAt(e, 0)).toBe(e.damage);
    expect(explosionDamageAt(e, e.radius / 2)).toBeCloseTo(e.damage / 2);
    expect(explosionDamageAt(e, e.radius)).toBe(0);
    expect(explosionDamageAt(e, -1)).toBe(e.damage);
  });

  it('a flash blinds most when close and looked at; less from the side, little from behind, none out of range', () => {
    const f = FLASH.flash;
    const eye = { x: 0, y: 1.6, z: 0 };
    const forward = { x: 0, y: 0, z: -1 };
    const ahead = flashAmount(f, eye, forward, { x: 0, y: 1.6, z: -2 });
    expect(ahead).toBeCloseTo(1 - 2 / f.radius);
    const side = flashAmount(f, eye, forward, { x: 2, y: 1.6, z: 0 });
    const behind = flashAmount(f, eye, forward, { x: 0, y: 1.6, z: 2 });
    expect(side).toBeLessThan(ahead);
    expect(behind).toBeLessThan(side);
    expect(behind).toBeCloseTo((1 - 2 / f.radius) * f.behindFactor);
    expect(flashAmount(f, eye, forward, { x: 0, y: 1.6, z: -f.radius - 1 })).toBe(0);
  });

  it('smoke grows, holds and thins out; detonation by fuse or once (almost) at rest', () => {
    const sm = SMOKE.smoke;
    expect(smokeRadiusAt(sm, 0)).toBe(0);
    expect(smokeRadiusAt(sm, sm.growSeconds / 2)).toBeCloseTo(sm.radius / 2);
    expect(smokeRadiusAt(sm, sm.durationSeconds / 2)).toBe(sm.radius);
    expect(smokeRadiusAt(sm, sm.durationSeconds)).toBe(0);
    const timer = HE.detonation;
    expect(grenadeDetonates(timer, timer.seconds - 0.01, 0)).toBe(false);
    expect(grenadeDetonates(timer, timer.seconds, 10)).toBe(true);
    const rest = SMOKE.detonation;
    expect(grenadeDetonates(rest, rest.minSeconds - 0.01, 0)).toBe(false); // too early even at rest
    expect(grenadeDetonates(rest, rest.minSeconds, rest.restSpeed + 1)).toBe(false); // still rolling
    expect(grenadeDetonates(rest, rest.minSeconds, rest.restSpeed)).toBe(true);
    expect(grenadeDetonates(rest, rest.maxSeconds, 50)).toBe(true);
  });
});

describe('the bomb in slot 5 (TASK 011, D-035)', () => {
  const withBomb = (): WeaponsState => createWeaponsState([...TRAINING_LOADOUT, ROUNDS_BOMB], WEAPONS);
  const BOMB = WEAPONS[ROUNDS_BOMB];

  it('is carried in slot 5 without ammo; 5 draws it, it fires nothing and does not slow the player', () => {
    const s = withBomb();
    expect(s.slots[5]).toBe(ROUNDS_BOMB);
    expect(s.ammo[ROUNDS_BOMB]).toBeUndefined();
    const held = step(s, input({ selectSlot: 5 })).state;
    expect(activeWeaponId(held)).toBe(ROUNDS_BOMB);
    expect(held.deployRemaining).toBeCloseTo(BOMB.deploySeconds);
    let state = held;
    for (let i = 0; i < 64; i++) {
      const r = step(state, input({ attack: true, attackPressed: true, attack2: true, attack2Pressed: true, reloadPressed: true }));
      expect(r.shots.length + r.strikes.length + r.throws.length).toBe(0);
      state = r.state;
    }
    expect(state.deployRemaining).toBe(0);
    expect(activeWeaponId(state)).toBe(ROUNDS_BOMB);
    expect(weaponSpeedScale(state, WEAPONS)).toBe(BOMB.moveSpeedMultiplier);
  });

  it('taking it from the hands draws the previous weapon; taken from the belt it changes nothing else', () => {
    const pistolThenBomb = step(step(withBomb(), input({ selectSlot: 2 })).state, input({ selectSlot: 5 })).state;
    expect(pistolThenBomb.previous).toBe(2);
    const gone = removeWeapon(pistolThenBomb, 5, WEAPONS);
    expect(gone.slots[5]).toBeUndefined();
    expect(gone.active).toBe(2);
    expect(gone.previous).toBeNull();
    expect(gone.deployRemaining).toBeCloseTo(PISTOL.deploySeconds);
    const s = withBomb();
    const belt = removeWeapon(s, 5, WEAPONS);
    expect(belt.active).toBe(1);
    expect(belt.slots[5]).toBeUndefined();
    expect(belt.deployRemaining).toBe(s.deployRemaining);
    expect(removeWeapon(belt, 5, WEAPONS)).toBe(belt);
    // Pressing 5 with no bomb does nothing.
    expect(step(belt, input({ selectSlot: 5 })).state.active).toBe(1);
  });

  it('without a previous weapon the lowest slot is drawn; a weapon given back goes to its slot undrawn', () => {
    const only = step(withBomb(), input({ selectSlot: 5 })).state;
    const noPrev = removeWeapon({ ...only, previous: null }, 5, WEAPONS);
    expect(noPrev.active).toBe(1);
    const back = giveWeapon(noPrev, ROUNDS_BOMB, WEAPONS);
    expect(back.slots[5]).toBe(ROUNDS_BOMB);
    expect(back.active).toBe(1);
    expect(giveWeapon(back, ROUNDS_BOMB, WEAPONS)).toBe(back);
    // Empty hands: the given weapon is drawn; a firearm comes loaded.
    const empty = createWeaponsState([], WEAPONS);
    const rifle = giveWeapon(empty, 'lochin_ar7', WEAPONS);
    expect(rifle.active).toBe(1);
    expect(rifle.ammo.lochin_ar7).toEqual({ magazine: RIFLE.magazineSize, reserve: RIFLE.reserveAmmo });
    expect(giveWeapon(empty, 'guldurak_he', WEAPONS)).toBe(empty);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_PHYSICS_CONFIG } from '@tactical/shared';
import { CollisionGroups, initPhysics, PhysicsWorld } from '../src/index.ts';
import { arena, box, drive } from './helpers.ts';

let physics: PhysicsWorld | null = null;
const create = async (solids: Parameters<typeof arena>[0] = []) => {
  physics = await PhysicsWorld.create();
  physics.loadMap(arena(solids));
  return physics;
};
afterEach(() => {
  physics?.dispose();
  physics = null;
});

const R = DEFAULT_PHYSICS_CONFIG.character.radius;

describe('initPhysics', () => {
  it('is idempotent', async () => {
    const [a, b] = await Promise.all([initPhysics(), initPhysics()]);
    expect(a).toBe(b);
  });
});

describe('PhysicsWorld basics', () => {
  it('uses the configured fixed timestep and gravity', async () => {
    const p = await create();
    expect(p.world.timestep).toBeCloseTo(1 / DEFAULT_PHYSICS_CONFIG.tickRate);
    expect(p.world.gravity.y).toBeCloseTo(-DEFAULT_PHYSICS_CONFIG.gravity);
  });

  it('raycast sees map geometry right after loading (before the first step)', async () => {
    const p = await create();
    const hit = p.raycast({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 100);
    expect(hit).not.toBeNull();
    expect(hit!.distance).toBeCloseTo(5);
    expect(hit!.point.y).toBeCloseTo(0);
    expect(hit!.normal.y).toBeCloseTo(1);
    expect(hit!.surface).toBe('sand');
  });

  it('raycast hits a wall at the right distance and reports its surface', async () => {
    const p = await create([box('wall', { x: 0, y: 2, z: -10 }, { x: 10, y: 4, z: 1 }, { surface: 'metal' })]);
    const hit = p.raycast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -2 }, 100);
    expect(hit!.distance).toBeCloseTo(9.5);
    expect(hit!.normal.z).toBeCloseTo(1);
    expect(hit!.surface).toBe('metal');
    expect(p.raycast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 5)).toBeNull(); // out of range
    expect(p.raycast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 0 }, 5)).toBeNull(); // invalid direction
  });

  it('bullet rays ignore player movement capsules; world-only queries ignore them too', async () => {
    const p = await create();
    const character = p.createCharacter({ x: 0, y: 0, z: -5 });
    p.step();
    const bullet = p.raycast({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 20);
    expect(bullet).toBeNull(); // nothing but the capsule in the way → passes through (hitboxes come later)
    const anyHit = p.raycast({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 20, {
      groups: CollisionGroups.player,
    });
    expect(anyHit?.colliderHandle).toBe(character.colliderHandle);
  });

  it('loadMap replaces the previous map', async () => {
    const p = await create([box('wall', { x: 0, y: 2, z: -10 }, { x: 10, y: 4, z: 1 })]);
    p.loadMap(arena());
    expect(p.raycast({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100)).toBeNull();
  });

  it('rotated solids are placed with the right orientation (ramp)', async () => {
    const angle = Math.atan2(2, 6);
    const p = await create([
      box('ramp', { x: 0, y: 1, z: -6 }, { x: 3, y: 0.01, z: Math.hypot(2, 6) }, { rotation: { x: angle, y: 0, z: 0 } }),
    ]);
    const nearEnd = p.raycast({ x: 0, y: 10, z: -3.5 }, { x: 0, y: -1, z: 0 }, 20);
    const farEnd = p.raycast({ x: 0, y: 10, z: -8.5 }, { x: 0, y: -1, z: 0 }, 20);
    expect(nearEnd!.point.y).toBeCloseTo(0.17, 1); // low end towards +Z
    expect(farEnd!.point.y).toBeCloseTo(1.83, 1); // high end towards -Z
  });

  it('dispose is idempotent and blocks further use', async () => {
    const p = await create();
    p.dispose();
    p.dispose();
    expect(() => p.step()).toThrow(/disposed/);
    physics = null;
  });
});

describe('CharacterBody (Rapier KCC)', () => {
  it('stands on the ground and never falls through it', async () => {
    const p = await create();
    const c = p.createCharacter({ x: 0, y: 0.5, z: 0 });
    const { last, history } = drive(p, c, 5);
    expect(last.grounded).toBe(true);
    expect(Math.min(...history.map((h) => h.position.y))).toBeGreaterThan(-0.01);
    expect(last.position.y).toBeLessThan(0.05);
  });

  it('a very fast fall does not tunnel through the ground', async () => {
    const p = await create();
    const c = p.createCharacter({ x: 0, y: 30, z: 0 });
    const { last } = drive(p, c, 1, { x: 0, z: 0 }, -80);
    expect(last.grounded).toBe(true);
    expect(last.position.y).toBeGreaterThan(-0.01);
  });

  it('is stopped by a wall and reports hitWall', async () => {
    const p = await create([box('wall', { x: 0, y: 2, z: -5 }, { x: 10, y: 4, z: 1 })]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    const { last, history } = drive(p, c, 3, { x: 0, z: -6 });
    const wallFace = -5 + 0.5;
    expect(last.position.z).toBeGreaterThan(wallFace + R - 0.01);
    expect(last.position.z).toBeLessThan(wallFace + R + 0.1);
    expect(history.some((h) => h.hitWall)).toBe(true);
  });

  it('slides along a wall when moving diagonally into it', async () => {
    const p = await create([box('wall', { x: 0, y: 2, z: -3 }, { x: 30, y: 4, z: 1 })]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    const { last } = drive(p, c, 2, { x: 3, z: -3 });
    expect(last.position.z).toBeGreaterThan(-2.5 + R - 0.01);
    expect(last.position.x).toBeGreaterThan(3); // kept sliding along X
  });

  it('cannot walk through a 1 m crate (higher than autostep) but climbs 0.3 m stairs', async () => {
    const crateWorld = await create([box('crate', { x: 0, y: 0.5, z: -3 }, { x: 1, y: 1, z: 1 })]);
    const c1 = crateWorld.createCharacter({ x: 0, y: 0, z: 0 });
    const blocked = drive(crateWorld, c1, 2, { x: 0, z: -5 }).last;
    expect(blocked.position.z).toBeGreaterThan(-2.5 + R - 0.01);
    expect(blocked.position.y).toBeLessThan(0.05);
    crateWorld.dispose();

    const steps = [1, 2, 3, 4].map((i) =>
      box(`step-${i}`, { x: 0, y: (i * 0.3) / 2, z: -2 - i * 0.5 }, { x: 3, y: i * 0.3, z: 0.5 }),
    );
    physics = await PhysicsWorld.create();
    physics.loadMap(arena([...steps, box('top', { x: 0, y: 0.6, z: -6 }, { x: 3, y: 1.2, z: 2 })]));
    const c2 = physics.createCharacter({ x: 0, y: 0, z: 0 });
    const climb = drive(physics, c2, 3, { x: 0, z: -3 }).history;
    const onTop = climb.filter((h) => h.grounded && h.position.y > 1.15);
    expect(onTop.length).toBeGreaterThan(0); // stood on the 1.2 m top via 0.3 m steps
  });

  it('walks up a gentle ramp but not up a steep one', async () => {
    const gentle = Math.atan2(2, 6); // 18°
    const p = await create([
      box('ramp', { x: 0, y: 1 - 0.2 * Math.cos(gentle), z: -6 - 0.2 * Math.sin(gentle) }, { x: 3, y: 0.4, z: 6.5 }, {
        rotation: { x: gentle, y: 0, z: 0 },
      }),
      box('top', { x: 0, y: 1, z: -12 }, { x: 3, y: 2, z: 6 }),
    ]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    const up = drive(p, c, 3, { x: 0, z: -4 }).history;
    expect(up.some((h) => h.grounded && h.position.y > 1.9)).toBe(true); // reached the 2 m platform
    p.dispose();

    const steep = (60 * Math.PI) / 180;
    physics = await PhysicsWorld.create();
    physics.loadMap(
      arena([
        box('steep', { x: 0, y: 1.5, z: -3 - 1.5 / Math.tan(steep) }, { x: 3, y: 0.4, z: 3 / Math.sin(steep) }, {
          rotation: { x: steep, y: 0, z: 0 },
        }),
      ]),
    );
    const c2 = physics.createCharacter({ x: 0, y: 0, z: 0 });
    const stuck = drive(physics, c2, 3, { x: 0, z: -4 }).last;
    expect(stuck.position.y).toBeLessThan(0.6);
  });

  it('jumps, hits a ceiling and reports hitCeiling', async () => {
    const p = await create([box('ceiling', { x: 0, y: 2.5, z: 0 }, { x: 6, y: 0.2, z: 6 })]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    drive(p, c, 0.3);
    const { history } = drive(p, c, 1, { x: 0, z: 0 }, 8);
    expect(history.some((h) => h.hitCeiling)).toBe(true);
    const top = Math.max(...history.map((h) => h.position.y));
    expect(top + DEFAULT_PHYSICS_CONFIG.character.standingHeight).toBeLessThanOrEqual(2.4 + 0.01);
  });

  it('crouch: fits under a 1.4 m roof only when crouched and cannot stand up there', async () => {
    const roof = box('roof', { x: 0, y: 1.55, z: -4 }, { x: 4, y: 0.3, z: 4 });
    const p = await create([roof]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    drive(p, c, 0.3);
    // Standing: blocked by the roof edge.
    const standing = drive(p, c, 2, { x: 0, z: -3 }).last;
    expect(standing.position.z).toBeGreaterThan(-2 + R - 0.05);
    // Crouched: passes under.
    expect(c.setStance('crouching')).toBe(true);
    const crouched = drive(p, c, 2, { x: 0, z: -2 }).last;
    expect(crouched.position.z).toBeLessThan(-3);
    expect(c.canStand()).toBe(false);
    expect(c.setStance('standing')).toBe(false);
    expect(c.getStance()).toBe('crouching');
    // Leave the roof and stand up.
    drive(p, c, 3, { x: 0, z: 2 });
    expect(c.canStand()).toBe(true);
    expect(c.setStance('standing')).toBe(true);
  });

  it('stands up only where the full standing capsule plus skin fits (BR-005)', async () => {
    // The standing capsule reaches feet + skin + height and the KCC keeps another skin gap: 1.84 m.
    for (const [ceilingBottom, canStand] of [
      [1.81, false],
      [1.83, false],
      [1.85, true],
    ] as const) {
      const p = await PhysicsWorld.create();
      p.loadMap(arena([box('ceiling', { x: 0, y: ceilingBottom + 0.1, z: 0 }, { x: 10, y: 0.2, z: 10 })]));
      const c = p.createCharacter({ x: 0, y: 0, z: 0 });
      c.setStance('crouching');
      drive(p, c, 0.3);
      expect(c.canStand(), `ceiling at ${ceilingBottom} m`).toBe(canStand);
      p.dispose();
    }
  });

  it('a slope too steep to climb blocks like a wall (BR-002)', async () => {
    const steep = (60 * Math.PI) / 180;
    const p = await create([
      box('steep', { x: 0, y: 1.5, z: -3 - 1.5 / Math.tan(steep) }, { x: 3, y: 0.4, z: 3 / Math.sin(steep) }, {
        rotation: { x: steep, y: 0, z: 0 },
      }),
    ]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    const { last } = drive(p, c, 3, { x: 0, z: -4 });
    expect(last.hitWall).toBe(true);
    expect(Math.hypot(last.appliedDelta.x, last.appliedDelta.z)).toBeLessThan(0.01);
  });

  it('stance change keeps the feet in place', async () => {
    const p = await create();
    const c = p.createCharacter({ x: 1, y: 0, z: 1 });
    drive(p, c, 0.5);
    const before = c.getFeetPosition();
    c.setStance('crouching');
    const after = c.getFeetPosition();
    expect(after.y).toBeCloseTo(before.y, 5);
    expect(after.x).toBeCloseTo(before.x, 5);
  });

  it('detects the surface under the feet', async () => {
    const p = await create([box('pad', { x: 0, y: 0.05, z: -6 }, { x: 4, y: 0.1, z: 4 }, { surface: 'concrete' })]);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    expect(drive(p, c, 0.5).last.surface).toBe('sand');
    const onPad = drive(p, c, 2, { x: 0, z: -3 }).last;
    expect(onPad.position.y).toBeGreaterThan(0.05);
    expect(onPad.surface).toBe('concrete');
  });

  it('several moves without a world step stay consistent (input replay)', async () => {
    const p = await create();
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    drive(p, c, 0.5);
    for (let i = 0; i < 10; i++) c.move({ x: 0.1, y: -0.01, z: 0 });
    expect(c.getFeetPosition().x).toBeCloseTo(1, 2);
  });

  it('teleport moves the character instantly', async () => {
    const p = await create();
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    c.teleport({ x: 5, y: 3, z: -2 });
    expect(c.getFeetPosition()).toEqual({ x: 5, y: 3, z: -2 });
    const landed = drive(p, c, 2).last;
    expect(landed.grounded).toBe(true);
    expect(landed.position.x).toBeCloseTo(5);
  });

  it('dispose removes the capsule from the world', async () => {
    const p = await create();
    const c = p.createCharacter({ x: 0, y: 0, z: -5 });
    p.step();
    c.dispose();
    c.dispose();
    p.step();
    expect(p.raycast({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 20, { groups: CollisionGroups.player })).toBeNull();
    expect(() => c.move({ x: 0, y: 0, z: 0 })).toThrow(/disposed/);
  });
});

describe('reusable API for weapons, grenades and the bomb', () => {
  it('projectile falls, bounces and comes to rest on the ground', async () => {
    const p = await create();
    const grenade = p.createProjectile({ position: { x: 0, y: 3, z: 0 }, velocity: { x: 4, y: 2, z: 0 }, radius: 0.05 });
    let maxUpwardAfterImpact = 0;
    let hitGround = false;
    for (let i = 0; i < 64 * 8; i++) {
      p.step();
      const pos = grenade.position();
      const vel = grenade.velocity();
      if (pos.y < 0.1) hitGround = true;
      if (hitGround) maxUpwardAfterImpact = Math.max(maxUpwardAfterImpact, vel.y);
    }
    const pos = grenade.position();
    expect(hitGround).toBe(true);
    expect(maxUpwardAfterImpact).toBeGreaterThan(0.1); // bounced
    expect(pos.y).toBeGreaterThan(0.03); // resting on, not inside, the ground
    expect(pos.y).toBeLessThan(0.08);
    expect(pos.x).toBeGreaterThan(1); // travelled forward
    grenade.dispose();
    grenade.dispose();
  });

  it('fast projectile does not tunnel through a thin wall (CCD)', async () => {
    const p = await create([box('thin', { x: 0, y: 2, z: -5 }, { x: 10, y: 4, z: 0.1 })]);
    const g = p.createProjectile({ position: { x: 0, y: 1.5, z: 0 }, velocity: { x: 0, y: 0, z: -120 }, radius: 0.05 });
    for (let i = 0; i < 32; i++) p.step();
    expect(g.position().z).toBeGreaterThan(-5);
  });

  it('line of sight: blocked by world geometry only, not by hitboxes or sensors (TASK 009)', async () => {
    const p = await create([box('wall', { x: 0, y: 1, z: -5 }, { x: 2, y: 1, z: 0.1 })]);
    const eye = { x: 0, y: 1.5, z: 0 };
    expect(p.lineOfSight(eye, { x: 0, y: 1.5, z: -10 })).toBe(false); // the wall
    expect(p.lineOfSight(eye, { x: 0, y: 3, z: -10 })).toBe(true); // over it
    expect(p.lineOfSight(eye, { x: 0, y: 1.5, z: -4 })).toBe(true); // in front of it
    expect(p.lineOfSight(eye, eye)).toBe(true);
    p.createHitbox({ targetId: 't', zone: 'chest', center: { x: 4, y: 1.5, z: -2 }, halfExtents: { x: 0.3, y: 0.3, z: 0.3 } });
    p.createSensorBox({ center: { x: 4, y: 1.5, z: -4 }, halfExtents: { x: 0.5, y: 0.5, z: 0.5 } });
    p.refreshQueries();
    expect(p.lineOfSight({ x: 4, y: 1.5, z: 0 }, { x: 4, y: 1.5, z: -6 })).toBe(true);
  });

  it('sensor zone detects points inside and never blocks movement', async () => {
    const p = await create();
    const site = p.createSensorBox({ center: { x: 0, y: 1, z: -5 }, halfExtents: { x: 2, y: 1, z: 2 } });
    expect(site.containsPoint({ x: 0.5, y: 0.2, z: -5.5 })).toBe(true);
    expect(site.containsPoint({ x: 0, y: 0.2, z: 0 })).toBe(false);
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    const walked = drive(p, c, 2, { x: 0, z: -4 }).last;
    expect(walked.position.z).toBeLessThan(-7); // walked straight through the trigger
    expect(p.raycast({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 20)).toBeNull(); // bullets ignore sensors
    site.dispose();
    expect(site.containsPoint({ x: 0.5, y: 0.2, z: -5.5 })).toBe(false);
  });
});

describe('movement smoothness (regression for KCC stalls)', () => {
  it('walking on flat ground never loses a tick of horizontal movement', async () => {
    const p = await create();
    const c = p.createCharacter({ x: -15, y: 0, z: 0 });
    drive(p, c, 0.3);
    const speed = 5;
    const { history } = drive(p, c, 6, { x: speed, z: 0.3 });
    const expected = Math.hypot(speed, 0.3) / DEFAULT_PHYSICS_CONFIG.tickRate;
    const stalls = history.filter((h) => Math.hypot(h.appliedDelta.x, h.appliedDelta.z) < 0.9 * expected);
    expect(stalls).toHaveLength(0);
    expect(history.every((h) => h.grounded)).toBe(true);
    expect(Math.max(...history.map((h) => Math.abs(h.position.y)))).toBeLessThan(0.02);
  });
});

describe('visual-only and clip solids', () => {
  it('solids with collision: false create no collider; invisible clip solids still collide', async () => {
    const p = await PhysicsWorld.create();
    physics = p;
    p.loadMap(
      arena([
        { ...box('visual', { x: 0, y: 2, z: -5 }, { x: 10, y: 4, z: 1 }), collision: false },
        { ...box('clip', { x: 0, y: 2, z: 5 }, { x: 10, y: 4, z: 1 }), visible: false },
      ]),
    );
    expect(p.raycast({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 20)).toBeNull();
    expect(p.raycast({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 20)?.distance).toBeCloseTo(4.5);
  });
});

describe('hitscan targets (TASK 006)', () => {
  const dummy = { targetId: 'dummy', zone: 'chest' as const, center: { x: 0, y: 0.9, z: -10 }, halfExtents: { x: 0.25, y: 0.9, z: 0.15 } };

  it('a bullet ray reports the hitbox owner; world geometry has no target id', async () => {
    const p = await create([box('wall', { x: 0, y: 1, z: -20 }, { x: 6, y: 2, z: 0.4 })]);
    p.createHitbox(dummy);
    p.refreshQueries();
    const hit = p.castBullet({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100);
    expect(hit).toMatchObject({ targetId: 'dummy', zone: 'chest', surface: null });
    expect(hit!.distance).toBeCloseTo(10 - 0.15, 3);
    const wall = p.castBullet({ x: 2, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100);
    expect(wall).toMatchObject({ targetId: null, zone: null, surface: 'concrete' });
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 5)).toBeNull(); // out of range
  });

  it('world geometry in front of a target blocks the bullet', async () => {
    const p = await create([box('cover', { x: 0, y: 1, z: -5 }, { x: 4, y: 2, z: 0.4 })]);
    p.createHitbox(dummy);
    p.refreshQueries();
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100)?.targetId).toBeNull();
  });

  it('a player clip stops the character but bullets pass through it; hitboxes never block movement', async () => {
    const p = await create();
    p.createPlayerClip({ center: { x: 0, y: 0.9, z: -4 }, halfExtents: { x: 1, y: 0.9, z: 0.15 } });
    p.createHitbox({ ...dummy, center: { x: 0, y: 0.9, z: -4 } });
    p.refreshQueries();
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100)?.targetId).toBe('dummy');
    const c = p.createCharacter({ x: 0, y: 0, z: 0 });
    const blocked = drive(p, c, 2, { x: 0, z: -3 }).last;
    expect(blocked.position.z).toBeGreaterThan(-4 + 0.15 + R - 0.05);
    expect(blocked.hitWall).toBe(true);

    // A hitbox alone does not block (players walk through each other's hitboxes; capsules collide instead).
    const q = await PhysicsWorld.create();
    q.loadMap(arena());
    q.createHitbox({ ...dummy, center: { x: 0, y: 0.9, z: -4 } });
    q.refreshQueries();
    const c2 = q.createCharacter({ x: 0, y: 0, z: 0 });
    expect(drive(q, c2, 2, { x: 0, z: -4 }).last.position.z).toBeLessThan(-6);
    q.dispose();
  });

  it('disposed hitboxes are no longer hit', async () => {
    const p = await create();
    const handle = p.createHitbox(dummy);
    p.refreshQueries();
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100)?.targetId).toBe('dummy');
    handle.dispose();
    handle.dispose(); // idempotent
    p.refreshQueries();
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 100)).toBeNull();
  });
});

describe('hit zones, disabled hitboxes, shooter exclusion (TASK 007)', () => {
  const ORIGIN = { x: 0, y: 1, z: 0 };
  const FORWARD = { x: 0, y: 0, z: -1 };
  /** Two stacked zones of one body 10 m ahead, a wall behind it. */
  const body = async () => {
    const p = await create([box('wall', { x: 0, y: 1, z: -20 }, { x: 6, y: 2, z: 0.4 })]);
    const half = { x: 0.25, y: 0.5, z: 0.15 };
    const legs = p.createHitbox({ targetId: 'bot', zone: 'legs', center: { x: 0, y: 0.5, z: -10 }, halfExtents: half });
    const chest = p.createHitbox({ targetId: 'bot', zone: 'chest', center: { x: 0, y: 1.5, z: -10 }, halfExtents: half });
    p.refreshQueries();
    return { p, legs, chest };
  };

  it('reports the zone of the hitbox that was hit', async () => {
    const { p } = await body();
    expect(p.castBullet({ x: 0, y: 0.5, z: 0 }, FORWARD, 100)).toMatchObject({ targetId: 'bot', zone: 'legs' });
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, FORWARD, 100)).toMatchObject({ targetId: 'bot', zone: 'chest' });
  });

  it('a disabled hitbox is passed through at once (no step needed) and is hit again when re-enabled', async () => {
    const { p, legs, chest } = await body();
    chest.setEnabled(false);
    legs.setEnabled(false);
    expect(chest.enabled).toBe(false);
    const through = p.castBullet({ x: 0, y: 1.5, z: 0 }, FORWARD, 100);
    expect(through).toMatchObject({ targetId: null, surface: 'concrete' });
    expect(through!.distance).toBeCloseTo(19.8, 3);
    p.step();
    expect(p.castBullet(ORIGIN, FORWARD, 100)?.targetId).toBeNull();
    chest.setEnabled(true);
    p.step(); // a re-enabled collider returns to the query BVH on the next step
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, FORWARD, 100)).toMatchObject({ targetId: 'bot', zone: 'chest' });
    expect(p.castBullet({ x: 0, y: 0.5, z: 0 }, FORWARD, 100)?.targetId).toBeNull(); // legs still disabled
  });

  it("the shooter's own hitboxes are ignored, other bodies behind them are still hit", async () => {
    const { p } = await body();
    p.createHitbox({ targetId: 'enemy', zone: 'head', center: { x: 0, y: 1.5, z: -15 }, halfExtents: { x: 0.2, y: 0.2, z: 0.2 } });
    p.refreshQueries();
    const from = { x: 0, y: 1.5, z: 0 };
    expect(p.castBullet(from, FORWARD, 100)?.targetId).toBe('bot');
    expect(p.castBullet(from, FORWARD, 100, 'bot')).toMatchObject({ targetId: 'enemy', zone: 'head' });
    expect(p.raycast(from, FORWARD, 100, { ignoreTargetId: 'bot' })?.targetId).toBe('enemy');
  });

  it('setEnabled after dispose is a no-op', async () => {
    const { p, chest } = await body();
    chest.dispose();
    expect(() => chest.setEnabled(false)).not.toThrow();
    p.refreshQueries();
    expect(p.castBullet({ x: 0, y: 1.5, z: 0 }, FORWARD, 100)?.targetId).toBeNull();
  });
});

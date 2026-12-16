import { describe, expect, it } from 'vitest';
import { ROUNDS_BOMB, WEAPONS, type Bombsite, type Vec3 } from '@tactical/shared';
import {
  bombMatchInput,
  bombsiteAt,
  canPickUpBomb,
  createBombState,
  defuseTicksFor,
  dropBomb,
  explodeBomb,
  inDefuseRange,
  moveDroppedBomb,
  pickUpBomb,
  plantTicksFor,
  stepDefuse,
  stepPlant,
  type BombState,
  type PlantInput,
} from '../src/index.ts';

const DT = 1 / 64;
const BOMB = WEAPONS[ROUNDS_BOMB];
const SITES: readonly Bombsite[] = [{ id: 'A', center: { x: 10, y: 1, z: 0 }, size: { x: 4, y: 3, z: 4 } }];
const ON_SITE: Vec3 = { x: 11, y: 0, z: -1 };
const OFF_SITE: Vec3 = { x: 0, y: 0, z: 0 };
const PLANTING: PlantInput = { holding: true, grounded: true, feet: ON_SITE, allowed: true };

const plantFor = (state: BombState, ticks: number, input: PlantInput = PLANTING) => {
  let s = state;
  let done = false;
  for (let i = 0; i < ticks; i++) ({ state: s, done } = stepPlant(s, input, SITES, BOMB, DT));
  return { state: s, done };
};

const planted = (): BombState => plantFor(createBombState('p1'), plantTicksFor(BOMB, DT)).state;

describe('bomb: plant (TASK 011, D-035)', () => {
  it('starts carried by its carrier', () => {
    expect(createBombState('p1')).toMatchObject({ status: 'carried', holderId: 'p1', position: null, plantTicks: 0 });
  });

  it('finds the site a point is in (box edges included)', () => {
    expect(bombsiteAt(SITES, ON_SITE)?.id).toBe('A');
    expect(bombsiteAt(SITES, { x: 12, y: -0.5, z: 2 })?.id).toBe('A');
    expect(bombsiteAt(SITES, { x: 12.01, y: 0, z: 0 })).toBeNull();
    expect(bombsiteAt(SITES, { x: 10, y: 3, z: 0 })).toBeNull();
    expect(bombsiteAt([], ON_SITE)).toBeNull();
  });

  it('plants after exactly plantSeconds of holding on a site, at the carrier\'s feet', () => {
    const total = plantTicksFor(BOMB, DT);
    expect(total).toBe(Math.round(BOMB.plantSeconds / DT));
    const almost = plantFor(createBombState('p1'), total - 1);
    expect(almost.state).toMatchObject({ status: 'carried', plantTicks: total - 1 });
    expect(almost.done).toBe(false);
    const done = plantFor(almost.state, 1);
    expect(done.done).toBe(true);
    expect(done.state).toMatchObject({ status: 'planted', holderId: null, position: ON_SITE, siteId: 'A', plantTicks: 0 });
  });

  it('letting go, leaving the ground, the round not being live or being off a site starts over', () => {
    const half = plantFor(createBombState('p1'), 50).state;
    for (const broken of [
      { ...PLANTING, holding: false },
      { ...PLANTING, grounded: false },
      { ...PLANTING, allowed: false },
      { ...PLANTING, feet: OFF_SITE },
    ]) {
      const r = stepPlant(half, broken, SITES, BOMB, DT);
      expect(r.state.plantTicks).toBe(0);
      expect(r.state.status).toBe('carried');
    }
    // Holding off a site never makes progress.
    expect(plantFor(createBombState('p1'), 500, { ...PLANTING, feet: OFF_SITE }).state.plantTicks).toBe(0);
  });

  it('only a carried bomb is planted', () => {
    const dropped = dropBomb(createBombState('p1'), ON_SITE, 0);
    expect(plantFor(dropped, 1000).state).toBe(dropped);
    const p = planted();
    expect(plantFor(p, 10).state).toBe(p);
  });
});

describe('bomb: defuse (TASK 011, D-035)', () => {
  it('defuses after defuseSeconds, half the time with a kit', () => {
    expect(defuseTicksFor(BOMB, false, DT)).toBe(Math.round(BOMB.defuseSeconds / DT));
    expect(defuseTicksFor(BOMB, true, DT)).toBe(Math.round(BOMB.kitDefuseSeconds / DT));
    for (const kit of [false, true]) {
      let s = planted();
      const total = defuseTicksFor(BOMB, kit, DT);
      for (let i = 0; i < total - 1; i++) {
        const r = stepDefuse(s, { defuserId: 'd1', kit }, BOMB, DT);
        expect(r.done).toBe(false);
        s = r.state;
      }
      expect(s).toMatchObject({ status: 'planted', defuserId: 'd1', defuseTicks: total - 1 });
      const r = stepDefuse(s, { defuserId: 'd1', kit }, BOMB, DT);
      expect(r.done).toBe(true);
      expect(r.state.status).toBe('defused');
    }
  });

  it('letting go starts over; another defender starts from zero', () => {
    let s = planted();
    for (let i = 0; i < 100; i++) s = stepDefuse(s, { defuserId: 'd1', kit: false }, BOMB, DT).state;
    expect(stepDefuse(s, { defuserId: null, kit: false }, BOMB, DT).state).toMatchObject({ defuserId: null, defuseTicks: 0 });
    expect(stepDefuse(s, { defuserId: 'd2', kit: false }, BOMB, DT).state).toMatchObject({ defuserId: 'd2', defuseTicks: 1 });
  });

  it('only a planted bomb is defused; reach is measured from the feet', () => {
    const carried = createBombState('p1');
    expect(stepDefuse(carried, { defuserId: 'd1', kit: true }, BOMB, DT).state).toBe(carried);
    const p = planted();
    expect(inDefuseRange(p, { x: ON_SITE.x + BOMB.defuseRangeMeters - 0.01, y: 0, z: ON_SITE.z }, BOMB)).toBe(true);
    expect(inDefuseRange(p, { x: ON_SITE.x + BOMB.defuseRangeMeters + 0.01, y: 0, z: ON_SITE.z }, BOMB)).toBe(false);
    expect(inDefuseRange(carried, ON_SITE, BOMB)).toBe(false);
  });
});

describe('bomb: drop and pick up (TASK 011, D-035)', () => {
  it('dropping lets go of it where it left the hand; it then moves with physics', () => {
    const half = plantFor(createBombState('p1'), 40).state;
    const d = dropBomb(half, { x: 1, y: 1.4, z: 2 }, 100);
    expect(d).toMatchObject({ status: 'dropped', holderId: 'p1', position: { x: 1, y: 1.4, z: 2 }, plantTicks: 0, droppedTick: 100 });
    expect(moveDroppedBomb(d, { x: 1, y: 0.1, z: 3 }).position).toEqual({ x: 1, y: 0.1, z: 3 });
    expect(dropBomb(d, OFF_SITE, 200)).toBe(d);
  });

  it('the dropper waits pickupDelaySeconds, anyone else picks it up at once; only within pickupRadius', () => {
    const d = dropBomb(createBombState('p1'), OFF_SITE, 100);
    const delay = Math.round(BOMB.pickupDelaySeconds / DT);
    expect(canPickUpBomb(d, 'p1', OFF_SITE, 100 + delay - 1, BOMB, DT)).toBe(false);
    expect(canPickUpBomb(d, 'p1', OFF_SITE, 100 + delay, BOMB, DT)).toBe(true);
    expect(canPickUpBomb(d, 'p2', OFF_SITE, 100, BOMB, DT)).toBe(true);
    const far = { x: BOMB.pickupRadius + 0.01, y: 0, z: 0 };
    expect(canPickUpBomb(d, 'p2', far, 10_000, BOMB, DT)).toBe(false);
    expect(pickUpBomb(d, 'p2')).toMatchObject({ status: 'carried', holderId: 'p2', position: null });
    expect(canPickUpBomb(createBombState('p1'), 'p2', OFF_SITE, 0, BOMB, DT)).toBe(false);
  });

  it('only a planted bomb explodes; the match sees planted / defused only', () => {
    const p = planted();
    expect(explodeBomb(p).status).toBe('exploded');
    const carried = createBombState('p1');
    expect(explodeBomb(carried)).toBe(carried);
    expect(bombMatchInput(null)).toBeNull();
    expect(bombMatchInput(carried)).toBeNull();
    expect(bombMatchInput(p)).toBe('planted');
    expect(bombMatchInput(stepDefuse({ ...p, defuseTicks: 10_000, defuserId: 'd' }, { defuserId: 'd', kit: false }, BOMB, DT).state)).toBe(
      'defused',
    );
    expect(bombMatchInput(explodeBomb(p))).toBeNull();
  });
});

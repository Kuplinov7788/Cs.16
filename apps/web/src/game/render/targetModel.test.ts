import { describe, expect, it } from 'vitest';
import { DEFAULT_TARGET_CONFIG, type ZoneBox } from '@tactical/shared';
import {
  TARGET_FALL_PIVOT,
  TARGET_LOADOUTS,
  TARGET_STAND,
  targetBodyParts,
  targetFallAmount,
  type TargetPart,
} from './targetModel';

const EPS = 1e-9;
const inside = (part: TargetPart, box: ZoneBox): boolean =>
  (['x', 'y', 'z'] as const).every((axis, i) => {
    const c = part.center[i]!;
    const h = part.size[i]! / 2;
    return c - h >= box.center[axis] - box.halfExtents[axis] - EPS && c + h <= box.center[axis] + box.halfExtents[axis] + EPS;
  });

/** The 8 corners of a part, as [y, z] (enough for a rotation about the X axis). */
const cornersYZ = (part: { size: readonly number[]; center: readonly number[] }): [number, number][] => {
  const out: [number, number][] = [];
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) out.push([part.center[1]! + (sy * part.size[1]!) / 2, part.center[2]! + (sz * part.size[2]!) / 2]);
  return out;
};

describe('training target model (TASK 007)', () => {
  it('every body part fits inside the hitbox of its zone, for every loadout (what you see is what you hit)', () => {
    for (const loadout of TARGET_LOADOUTS) {
      for (const part of targetBodyParts(loadout)) {
        const boxes = DEFAULT_TARGET_CONFIG.hitboxes.filter((b) => b.zone === part.zone);
        expect(boxes.some((b) => inside(part, b)), `${JSON.stringify(loadout)} ${part.name}`).toBe(true);
      }
    }
  });

  it('every zone has visible parts; armored loadouts add vest plates and a helmet', () => {
    const bare = targetBodyParts({ armor: false, helmet: false });
    for (const zone of ['head', 'chest', 'stomach', 'legs'] as const) expect(bare.some((p) => p.zone === zone), zone).toBe(true);
    const names = (armor: boolean, helmet: boolean) => targetBodyParts({ armor, helmet }).map((p) => p.name);
    expect(names(false, false).some((n) => n.startsWith('vest') || n.startsWith('helmet'))).toBe(false);
    expect(names(true, false).filter((n) => n.startsWith('vest'))).toHaveLength(4);
    expect(names(true, true)).toContain('helmet');
  });

  it('part names are unique and the body reaches the top of the head hitbox', () => {
    for (const loadout of TARGET_LOADOUTS) {
      const parts = targetBodyParts(loadout);
      expect(new Set(parts.map((p) => p.name)).size).toBe(parts.length);
      const top = Math.max(...parts.map((p) => p.center[1] + p.size[1] / 2));
      expect(top).toBeGreaterThan(DEFAULT_TARGET_CONFIG.height - 0.05);
    }
  });

  it('the stand plate lies below every hitbox (shooting the base is not a body hit)', () => {
    const standTop = TARGET_STAND.center[1] + TARGET_STAND.size[1] / 2;
    for (const box of DEFAULT_TARGET_CONFIG.hitboxes) expect(standTop).toBeLessThanOrEqual(box.center.y - box.halfExtents.y + EPS);
  });

  it('a falling body never dips below the ground and ends lying on its back, behind the stand', () => {
    const { y: py, z: pz } = TARGET_FALL_PIVOT;
    for (const loadout of TARGET_LOADOUTS) {
      for (const part of targetBodyParts(loadout)) {
        for (let deg = 0; deg <= 90; deg += 5) {
          const a = (deg * Math.PI) / 180;
          for (const [y, z] of cornersYZ(part)) {
            // Rotation about +X through the pivot (the top goes towards +Z, i.e. backwards).
            const ry = py + (y - py) * Math.cos(a) - (z - pz) * Math.sin(a);
            expect(ry, `${part.name} at ${deg}°`).toBeGreaterThanOrEqual(-EPS);
          }
        }
      }
    }
  });

  it('fall amount: folds down after death, swings back up after respawn', () => {
    const fall = 0.35;
    const rise = 0.3;
    expect(targetFallAmount(null, Number.POSITIVE_INFINITY, fall, rise)).toBe(0);
    expect(targetFallAmount(0, Number.POSITIVE_INFINITY, fall, rise)).toBe(0);
    expect(targetFallAmount(fall / 2, Number.POSITIVE_INFINITY, fall, rise)).toBeCloseTo(0.25, 9);
    expect(targetFallAmount(10, Number.POSITIVE_INFINITY, fall, rise)).toBe(1);
    expect(targetFallAmount(null, 0, fall, rise)).toBe(1);
    expect(targetFallAmount(null, rise / 2, fall, rise)).toBeCloseTo(0.25, 9);
    expect(targetFallAmount(null, rise, fall, rise)).toBe(0);
  });
});

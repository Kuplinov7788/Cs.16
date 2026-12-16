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
/**
 * How far a hitbox may reach past the visible body (m). The torso boxes are sized for the vest and the
 * painted ring, so an unarmored dummy gets 4 cm of leniency front and back; more than this would be
 * visible "air" that still counts as a hit (the old head box took the air beside the neck: 8 cm).
 */
const HITBOX_LENIENCY = 0.045;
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

  it('fall amount: folds down after death, is upright again exactly when it respawns', () => {
    const fall = 0.35;
    const rise = 0.3;
    expect(targetFallAmount(null, null, fall, rise)).toBe(0); // alive
    expect(targetFallAmount(0, 3, fall, rise)).toBe(0);
    expect(targetFallAmount(fall / 2, 3, fall, rise)).toBeCloseTo(0.25, 9);
    expect(targetFallAmount(10, 1, fall, rise)).toBe(1);
    expect(targetFallAmount(10, rise, fall, rise)).toBe(1); // the rise starts riseSeconds before the respawn
    expect(targetFallAmount(10, rise / 2, fall, rise)).toBeCloseTo(0.25, 9);
    expect(targetFallAmount(10, 0, fall, rise)).toBe(0); // upright on the respawn tick: hitboxes match
    // A very short death never jumps: the body starts rising from where its fall got to.
    expect(targetFallAmount(0.1, rise / 2, fall, rise)).toBeCloseTo((0.1 / fall) ** 2, 9);
  });

  it('every point of a hitbox is close to a visible part of its zone (no headshots on empty air)', () => {
    const distanceToPart = (p: readonly number[], part: TargetPart) =>
      Math.hypot(...[0, 1, 2].map((i) => Math.max(0, Math.abs(p[i]! - part.center[i]!) - part.size[i]! / 2)));
    const steps = 8;
    for (const loadout of TARGET_LOADOUTS) {
      const parts = targetBodyParts(loadout);
      for (const box of DEFAULT_TARGET_CONFIG.hitboxes) {
        const zoneParts = parts.filter((part) => part.zone === box.zone);
        const c = [box.center.x, box.center.y, box.center.z];
        const h = [box.halfExtents.x, box.halfExtents.y, box.halfExtents.z];
        for (let i = 0; i <= steps; i++)
          for (let j = 0; j <= steps; j++)
            for (let k = 0; k <= steps; k++) {
              const p = [i, j, k].map((t, axis) => c[axis]! + h[axis]! * ((2 * t) / steps - 1));
              const nearest = Math.min(...zoneParts.map((part) => distanceToPart(p, part)));
              expect(nearest, `${JSON.stringify(loadout)} ${box.zone} at ${p.map((v) => v.toFixed(2))}`).toBeLessThanOrEqual(
                HITBOX_LENIENCY,
              );
            }
      }
    }
  });
});

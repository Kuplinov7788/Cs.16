import { describe, expect, it } from 'vitest';
import {
  horizontalLength,
  lerpVec3,
  moveTowards,
  quatFromEulerXYZ,
  rotateVec3ByQuat,
  wrapAngle,
} from '../src/index.ts';

describe('vec3 math', () => {
  it('moveTowards never overshoots', () => {
    expect(moveTowards(0, 10, 3)).toBe(3);
    expect(moveTowards(9, 10, 3)).toBe(10);
    expect(moveTowards(0, -10, 4)).toBe(-4);
  });

  it('wrapAngle keeps angles in (-PI, PI]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(Math.PI / 2 + 4 * Math.PI)).toBeCloseTo(Math.PI / 2);
    for (let a = -20; a <= 20; a += 0.37) {
      const w = wrapAngle(a);
      expect(w).toBeGreaterThan(-Math.PI - 1e-9);
      expect(w).toBeLessThanOrEqual(Math.PI + 1e-9);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a));
      expect(Math.sin(w)).toBeCloseTo(Math.sin(a));
    }
  });

  it('horizontalLength ignores Y', () => {
    expect(horizontalLength({ x: 3, y: 100, z: 4 })).toBe(5);
  });

  it('lerpVec3 interpolates component-wise', () => {
    expect(lerpVec3({ x: 0, y: 0, z: 0 }, { x: 2, y: 4, z: -6 }, 0.5)).toEqual({ x: 1, y: 2, z: -3 });
  });

  it('quatFromEulerXYZ rotates like three.js Euler XYZ', () => {
    // 90° around Y: +X -> -Z
    const qy = quatFromEulerXYZ(0, Math.PI / 2, 0);
    const r1 = rotateVec3ByQuat({ x: 1, y: 0, z: 0 }, qy);
    expect(r1.x).toBeCloseTo(0);
    expect(r1.z).toBeCloseTo(-1);
    // 90° around X: +Z -> -Y
    const qx = quatFromEulerXYZ(Math.PI / 2, 0, 0);
    const r2 = rotateVec3ByQuat({ x: 0, y: 0, z: 1 }, qx);
    expect(r2.y).toBeCloseTo(-1);
    expect(r2.z).toBeCloseTo(0);
    // unit length
    const q = quatFromEulerXYZ(0.3, -1.1, 2.2);
    expect(Math.hypot(q.x, q.y, q.z, q.w)).toBeCloseTo(1);
  });
});

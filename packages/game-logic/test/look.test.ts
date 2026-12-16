import { describe, expect, it } from 'vitest';
import { DEFAULT_MOUSE_CONFIG, degToRad } from '@tactical/shared';
import { applyLookDelta } from '../src/index.ts';

const opts = { sensitivity: 1, invertY: false, mouse: DEFAULT_MOUSE_CONFIG };

describe('applyLookDelta', () => {
  it('mouse right turns right (yaw decreases), mouse down looks down', () => {
    const r = applyLookDelta({ yaw: 0, pitch: 0 }, 10, 10, opts);
    expect(r.yaw).toBeLessThan(0);
    expect(r.pitch).toBeLessThan(0);
  });

  it('sensitivity scales rotation linearly', () => {
    const a = applyLookDelta({ yaw: 0, pitch: 0 }, 100, 0, { ...opts, sensitivity: 1 });
    const b = applyLookDelta({ yaw: 0, pitch: 0 }, 100, 0, { ...opts, sensitivity: 2 });
    expect(b.yaw).toBeCloseTo(a.yaw * 2);
  });

  it('pitch is clamped to the anatomical limit, yaw is free (360°)', () => {
    const limit = degToRad(DEFAULT_MOUSE_CONFIG.pitchLimitDeg);
    expect(applyLookDelta({ yaw: 0, pitch: 0 }, 0, -1e6, opts).pitch).toBeCloseTo(limit);
    expect(applyLookDelta({ yaw: 0, pitch: 0 }, 0, 1e6, opts).pitch).toBeCloseTo(-limit);
    let look = { yaw: 0, pitch: 0 };
    let total = 0;
    for (let i = 0; i < 100; i++) {
      const next = applyLookDelta(look, -50, 0, opts);
      let d = next.yaw - look.yaw;
      if (d < -Math.PI) d += 2 * Math.PI;
      total += d;
      look = next;
    }
    expect(total).toBeGreaterThan(2 * Math.PI); // turned more than a full circle
    expect(Math.abs(look.yaw)).toBeLessThanOrEqual(Math.PI);
  });

  it('invertY flips vertical direction', () => {
    const r = applyLookDelta({ yaw: 0, pitch: 0 }, 0, 10, { ...opts, invertY: true });
    expect(r.pitch).toBeGreaterThan(0);
  });

  it('ignores non-finite deltas and clamps sensitivity', () => {
    const r = applyLookDelta({ yaw: 0.5, pitch: 0.1 }, Number.NaN, Number.POSITIVE_INFINITY, opts);
    expect(r).toEqual({ yaw: 0.5, pitch: 0.1 });
    const huge = applyLookDelta({ yaw: 0, pitch: 0 }, 10, 0, { ...opts, sensitivity: 1000 });
    const max = applyLookDelta({ yaw: 0, pitch: 0 }, 10, 0, { ...opts, sensitivity: DEFAULT_MOUSE_CONFIG.maxSensitivity });
    expect(huge.yaw).toBeCloseTo(max.yaw);
  });
});

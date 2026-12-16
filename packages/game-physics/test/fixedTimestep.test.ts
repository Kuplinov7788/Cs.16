import { describe, expect, it } from 'vitest';
import { FixedTimestep } from '../src/index.ts';

describe('FixedTimestep', () => {
  const dt = 1 / 64;

  it('runs the same number of steps regardless of frame rate', () => {
    for (const fps of [30, 60, 75, 144, 240]) {
      const stepper = new FixedTimestep(dt, 8, 0.25);
      let steps = 0;
      for (let i = 0; i < fps * 2; i++) steps += stepper.advance(1 / fps, () => undefined).steps;
      expect(Math.abs(steps - 128)).toBeLessThanOrEqual(1); // 2 seconds at 64 Hz
    }
  });

  it('alpha is the fraction of an unfinished step', () => {
    const stepper = new FixedTimestep(dt, 8, 0.25);
    const r = stepper.advance(dt * 2.5, () => undefined);
    expect(r.steps).toBe(2);
    expect(r.alpha).toBeCloseTo(0.5);
  });

  it('caps sub-steps and clamps huge frames (no spiral of death)', () => {
    const stepper = new FixedTimestep(dt, 4, 0.25);
    const r = stepper.advance(10, () => undefined);
    expect(r.steps).toBe(4);
    expect(r.droppedTime).toBeGreaterThan(0);
    expect(r.alpha).toBeLessThan(1);
    const next = stepper.advance(0, () => undefined);
    expect(next.steps).toBe(0);
  });

  it('ignores invalid frame times', () => {
    const stepper = new FixedTimestep(dt, 8, 0.25);
    expect(stepper.advance(Number.NaN, () => undefined).steps).toBe(0);
    expect(stepper.advance(-1, () => undefined).steps).toBe(0);
  });

  it('passes the fixed delta to the step callback and can be reset', () => {
    const stepper = new FixedTimestep(dt, 8, 0.25);
    const seen: number[] = [];
    stepper.advance(dt * 1.5, (d) => seen.push(d));
    expect(seen).toEqual([dt]);
    stepper.reset();
    expect(stepper.advance(dt * 0.5, () => undefined).steps).toBe(0);
  });

  it('reset inside the step callback (respawn) leaves no negative time behind (BR-010)', () => {
    const stepper = new FixedTimestep(dt, 8, 0.25);
    let calls = 0;
    const frame = stepper.advance(dt * 3.5, () => {
      calls++;
      if (calls === 1) stepper.reset();
    });
    expect(frame.steps).toBe(1); // the rest of the frame is discarded after a reset
    expect(frame.alpha).toBe(0);
    expect(stepper.advance(dt, () => undefined).steps).toBe(1);
  });

  it('rejects invalid construction', () => {
    expect(() => new FixedTimestep(0, 8, 0.25)).toThrow(RangeError);
    expect(() => new FixedTimestep(dt, 0, 0.25)).toThrow(RangeError);
  });
});

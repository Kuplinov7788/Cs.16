import { describe, expect, it } from 'vitest';
import { DEFAULT_RENDER_CONFIG } from '@tactical/shared';
import { SMOKE_CENTRE_LIFT, smokePuffs } from './smokeModel';

describe('smoke cloud layout (TASK 009)', () => {
  const puffs = smokePuffs(DEFAULT_RENDER_CONFIG.smokePuffs);

  it('is deterministic and has the requested number of puffs', () => {
    expect(puffs).toHaveLength(DEFAULT_RENDER_CONFIG.smokePuffs);
    expect(smokePuffs(DEFAULT_RENDER_CONFIG.smokePuffs)).toEqual(puffs);
  });

  it('stays within the cloud radius and does not sink far into the ground', () => {
    for (const p of puffs) {
      expect(Math.hypot(p.x, p.y, p.z) + p.scale).toBeLessThanOrEqual(1.1);
      expect(SMOKE_CENTRE_LIFT + p.y - p.scale).toBeGreaterThan(-0.3);
    }
  });

  it('covers the centre: no line of sight through the middle of the cloud', () => {
    // Every horizontal ray through the centre passes inside at least one puff.
    for (let a = 0; a < 360; a += 15) {
      const dx = Math.cos((a * Math.PI) / 180);
      const dz = Math.sin((a * Math.PI) / 180);
      const blocked = puffs.some((p) => {
        const along = p.x * dx + p.z * dz;
        const off = Math.hypot(p.x - along * dx, p.y, p.z - along * dz);
        return off < p.scale;
      });
      expect(blocked, `${a}°`).toBe(true);
    }
  });
});

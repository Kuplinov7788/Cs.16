import { describe, expect, it } from 'vitest';
import { DEFAULT_TARGET_CONFIG } from '@tactical/shared';
import { TARGET_PARTS } from './targetModel';

describe('training target model', () => {
  it('every visible part fits inside the hitbox, so what you see is what you can hit', () => {
    const { width, height, depth } = DEFAULT_TARGET_CONFIG;
    const eps = 1e-9;
    for (const part of TARGET_PARTS) {
      const [sx, sy, sz] = part.size;
      const [cx, cy, cz] = part.center;
      expect(Math.abs(cx) + sx / 2, part.name).toBeLessThanOrEqual(width / 2 + eps);
      expect(cy - sy / 2, part.name).toBeGreaterThanOrEqual(-eps);
      expect(cy + sy / 2, part.name).toBeLessThanOrEqual(height + eps);
      expect(Math.abs(cz) + sz / 2, part.name).toBeLessThanOrEqual(depth / 2 + eps);
    }
  });

  it('has unique part names and a body that reaches the top of the hitbox', () => {
    expect(new Set(TARGET_PARTS.map((p) => p.name)).size).toBe(TARGET_PARTS.length);
    const top = Math.max(...TARGET_PARTS.map((p) => p.center[1] + p.size[1] / 2));
    expect(top).toBeGreaterThan(DEFAULT_TARGET_CONFIG.height - 0.05);
  });
});

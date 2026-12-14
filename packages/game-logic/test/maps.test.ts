import { describe, expect, it } from 'vitest';
import { MAPS, getMapDefinition, isMapId, validateMapDefinition } from '../src';

describe('maps', () => {
  it('every registered map is valid', () => {
    for (const map of Object.values(MAPS)) {
      expect(validateMapDefinition(map)).toEqual([]);
    }
  });

  it('validator catches broken data', () => {
    const broken = {
      ...getMapDefinition('training'),
      spawns: [{ position: { x: 0, y: -0.2, z: 0 }, yaw: 0 }],
      solids: [
        { id: 'a', center: { x: 0, y: -0.5, z: 0 }, size: { x: 10, y: 1, z: 10 }, surface: 'sand', look: 'sand' },
        { id: 'a', center: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 1, z: 1 }, surface: 'sand', look: 'sand' },
      ],
    } as const;
    const problems = validateMapDefinition(broken);
    expect(problems.some((p) => p.includes('duplicate'))).toBe(true);
    expect(problems.some((p) => p.includes('positive'))).toBe(true);
    expect(problems.some((p) => p.includes('inside solid'))).toBe(true);
  });

  it('isMapId only accepts registered ids', () => {
    expect(isMapId('training')).toBe(true);
    expect(isMapId('__proto__')).toBe(false);
    expect(isMapId('unknown')).toBe(false);
  });
});

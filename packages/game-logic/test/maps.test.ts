import { describe, expect, it } from 'vitest';
import { MAPS, getMapDefinition, isMapId, validateMapDefinition } from '../src/index.ts';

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

describe('bombsites (D-035)', () => {
  it('the training map has site A on open ground', () => {
    const map = getMapDefinition('training');
    expect(map.bombsites?.map((s) => s.id)).toEqual(['A']);
    const site = map.bombsites![0]!;
    // Feet standing on the floor are inside; nothing solid stands in the box.
    expect(site.center.y - site.size.y / 2).toBeLessThan(0);
    expect(site.center.y + site.size.y / 2).toBeGreaterThan(0);
    for (const solid of map.solids) {
      if (solid.id === 'ground' || solid.collision === false) continue;
      const overlaps = (['x', 'y', 'z'] as const).every(
        (a) => Math.abs(solid.center[a] - site.center[a]) < (solid.size[a] + site.size[a]) / 2,
      );
      expect(overlaps, solid.id).toBe(false);
    }
  });

  it('validator rejects duplicate, empty, flat and lost bombsites', () => {
    const map = getMapDefinition('training');
    const box = { center: { x: 0, y: 1, z: 0 }, size: { x: 4, y: 3, z: 4 } };
    const problems = validateMapDefinition({
      ...map,
      bombsites: [
        { id: 'A', ...box },
        { id: 'A', ...box },
        { id: '', ...box },
        { id: 'flat', center: box.center, size: { x: 4, y: 0, z: 4 } },
        { id: 'lost', center: { x: 0, y: -40, z: 0 }, size: box.size },
      ],
    });
    expect(problems).toEqual([
      'bombsite id "A" is empty or duplicate',
      'bombsite id "" is empty or duplicate',
      'bombsite "flat" must have a finite center and a positive size',
      'bombsite "lost" is below killY',
    ]);
  });
});

describe('training map stairs', () => {
  it('uses visual steps with an invisible clip ramp', () => {
    const map = getMapDefinition('training');
    const clip = map.solids.find((s) => s.id === 'stairs-clip');
    expect(clip?.visible).toBe(false);
    const steps = map.solids.filter((s) => s.id.startsWith('stair-'));
    expect(steps).toHaveLength(6);
    expect(steps.filter((s) => s.collision !== false)).toHaveLength(1); // only the top step collides
  });

  it('rejects a solid that is neither visible nor collidable', () => {
    const map = getMapDefinition('training');
    const ghost = { ...map.solids[0]!, id: 'ghost', collision: false, visible: false };
    expect(validateMapDefinition({ ...map, solids: [...map.solids, ghost] }).some((p) => p.includes('ghost'))).toBe(true);
  });

  it('validates training targets (duplicates, inside solids, below killY)', () => {
    const map = getMapDefinition('training');
    expect(map.targets?.length).toBe(3);
    const broken = {
      ...map,
      targets: [
        { id: 't', position: { x: 0, y: 0, z: 0 }, yaw: 0 },
        { id: 't', position: { x: 0, y: -50, z: 0 }, yaw: 0 },
        { id: 'in-pillar', position: { x: 8, y: 0, z: 4 }, yaw: 0 },
      ],
    };
    const problems = validateMapDefinition(broken);
    expect(problems.some((p) => p.includes('duplicate target'))).toBe(true);
    expect(problems.some((p) => p.includes('below killY'))).toBe(true);
    expect(problems.some((p) => p.includes('inside solid "pillar"'))).toBe(true);
  });

  it('validates target protection: armor 0…max, helmet only with armor', () => {
    const map = getMapDefinition('training');
    const at = { position: { x: 0, y: 0, z: -18 }, yaw: 0 };
    const broken = {
      ...map,
      targets: [
        { id: 'over', ...at, armor: 101 },
        { id: 'fraction', ...at, armor: 12.5 },
        { id: 'bare-helmet', ...at, helmet: true },
        { id: 'ok', ...at, armor: 50, helmet: true },
      ],
    };
    expect(validateMapDefinition(broken)).toEqual([
      'target "over" armor must be an integer in 0…100',
      'target "fraction" armor must be an integer in 0…100',
      'target "bare-helmet" has a helmet without armor',
    ]);
  });
});

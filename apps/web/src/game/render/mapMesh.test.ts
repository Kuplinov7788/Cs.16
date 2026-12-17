import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import type { MapBox, MapDefinition } from '@tactical/shared';
import { MAPS } from '@tactical/game-logic';
import { createWorldUvBox } from './geometry';
import { buildMapMeshes, NO_SHADOW_CAST, solidMatrix } from './mapMesh';
import { TEXTURE_TILE_METERS } from './textures';

const VERTICES_PER_BOX = 24;
const EPS = 1e-6;

/** The world-space box a solid covers, from its own geometry (rotation included). */
const solidBounds = (solid: MapBox): Box3 =>
  new Box3().setFromBufferAttribute(
    createWorldUvBox(solid.size.x, solid.size.y, solid.size.z, 1).applyMatrix4(solidMatrix(solid)).getAttribute('position') as never,
  );

describe('static map meshes (TASK 015)', () => {
  for (const map of Object.values(MAPS)) {
    describe(map.id, () => {
      const groups = buildMapMeshes(map);
      const visible = map.solids.filter((s) => s.visible !== false);

      it('one draw per look and shadow flag; every visible box exactly once, no clip brush', () => {
        const looks = new Set(visible.map((s) => `${s.look}:${!NO_SHADOW_CAST.has(s.id)}`));
        expect(groups).toHaveLength(looks.size);
        expect(new Set(groups.map((g) => g.key)).size).toBe(groups.length);
        expect(groups.flatMap((g) => g.solidIds).sort()).toEqual(visible.map((s) => s.id).sort());
        for (const g of groups) {
          expect(g.geometry.getAttribute('position').count, g.key).toBe(g.solidIds.length * VERTICES_PER_BOX);
          for (const id of g.solidIds) {
            const solid = map.solids.find((s) => s.id === id)!;
            expect(solid.look, id).toBe(g.look);
            expect(NO_SHADOW_CAST.has(id), id).toBe(!g.castShadow);
          }
        }
        expect(groups.length).toBeLessThan(visible.length / 3);
      });

      it('each group covers exactly the boxes it holds, in world space', () => {
        for (const g of groups) {
          const expected = new Box3();
          for (const id of g.solidIds) expected.union(solidBounds(map.solids.find((s) => s.id === id)!));
          const box = g.geometry.boundingBox!;
          for (const axis of ['x', 'y', 'z'] as const) {
            expect(box.min[axis], `${g.key} min ${axis}`).toBeCloseTo(expected.min[axis], 6);
            expect(box.max[axis], `${g.key} max ${axis}`).toBeCloseTo(expected.max[axis], 6);
          }
        }
      });
    });
  }

  const single = (solid: Partial<MapBox>): MapDefinition => ({
    ...MAPS.training,
    solids: [{ id: 'one', center: { x: 3, y: 1, z: -2 }, size: { x: 2, y: 0.2, z: 4 }, surface: 'wood', look: 'woodCrate', ...solid }],
  });

  it('bakes the placement and rotation into the vertices (XYZ order, like the physics)', () => {
    const [flat] = buildMapMeshes(single({}));
    const flatBox = flat!.geometry.boundingBox!;
    // Float32 vertices: compare to 6 digits.
    expect(flatBox.getSize(new Vector3()).toArray()).toEqual([2, 0.2, 4].map((v) => expect.closeTo(v, 6)));
    expect(flatBox.getCenter(new Vector3()).toArray()).toEqual([3, 1, -2].map((v) => expect.closeTo(v, 6)));
    // A quarter turn about X stands the 4 m side up.
    const [tilted] = buildMapMeshes(single({ rotation: { x: Math.PI / 2, y: 0, z: 0 } }));
    const size = tilted!.geometry.boundingBox!.getSize(new Vector3());
    expect(size.toArray()).toEqual([2, 4, 0.2].map((v) => expect.closeTo(v, 6)));
  });

  it('keeps every box\'s own world-scaled UVs (same texel density as one mesh per box)', () => {
    const solid = single({}).solids[0]!;
    const [group] = buildMapMeshes(single({}));
    const own = createWorldUvBox(solid.size.x, solid.size.y, solid.size.z, TEXTURE_TILE_METERS[solid.look]).getAttribute('uv');
    const merged = group!.geometry.getAttribute('uv');
    expect(merged.count).toBe(own.count);
    for (let i = 0; i < own.count; i++) {
      expect(Math.abs(merged.getX(i) - own.getX(i))).toBeLessThan(EPS);
      expect(Math.abs(merged.getY(i) - own.getY(i))).toBeLessThan(EPS);
    }
  });

  it('the ground casts no shadow but still sits in its own draw', () => {
    const groups = buildMapMeshes(MAPS.sarob);
    const ground = groups.find((g) => g.solidIds.includes('ground'))!;
    expect(ground.castShadow).toBe(false);
    expect(ground.solidIds).toEqual(['ground']);
  });
});

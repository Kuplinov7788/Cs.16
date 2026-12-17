import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapBox, MapDefinition, SolidLook } from '@tactical/shared';
import { createWorldUvBox } from './geometry';
import { TEXTURE_TILE_METERS } from './textures';

/** Solids that would only waste shadow-map fill rate. */
export const NO_SHADOW_CAST: ReadonlySet<string> = new Set(['ground']);

/** One draw call of the static map: every visible box of one look that casts (or does not cast) a shadow. */
export interface MapMeshGroup {
  /** `<look>` or `<look>:noshadow`, unique per map. */
  readonly key: string;
  readonly look: SolidLook;
  readonly castShadow: boolean;
  /** World-space geometry: the boxes already moved and rotated, each keeping its own world-scaled UVs. */
  readonly geometry: BufferGeometry;
  readonly solidIds: readonly string[];
}

/** The box's placement, with the same XYZ Euler order the physics uses (`quatFromEulerXYZ`). */
export const solidMatrix = (solid: MapBox): Matrix4 => {
  const rotation = solid.rotation ?? { x: 0, y: 0, z: 0 };
  return new Matrix4().compose(
    new Vector3(solid.center.x, solid.center.y, solid.center.z),
    new Quaternion().setFromEuler(new Euler(rotation.x, rotation.y, rotation.z, 'XYZ')),
    new Vector3(1, 1, 1),
  );
};

/**
 * The static map as a few merged meshes (TASK 015): one per look and shadow flag instead of one per box. The map
 * never moves, so baking the placement into the vertices changes nothing on screen — the texture density stays
 * per box (`createWorldUvBox`), the shadow map is still drawn once (D-027) — and the draw calls drop from one per box
 * to one per look. Groups come in map order of their first box (deterministic).
 */
export const buildMapMeshes = (map: MapDefinition): MapMeshGroup[] => {
  const groups = new Map<string, { look: SolidLook; castShadow: boolean; parts: BufferGeometry[]; ids: string[] }>();
  for (const solid of map.solids) {
    if (solid.visible === false) continue;
    const castShadow = !NO_SHADOW_CAST.has(solid.id);
    const key = castShadow ? solid.look : `${solid.look}:noshadow`;
    let group = groups.get(key);
    if (!group) {
      group = { look: solid.look, castShadow, parts: [], ids: [] };
      groups.set(key, group);
    }
    const part = createWorldUvBox(solid.size.x, solid.size.y, solid.size.z, TEXTURE_TILE_METERS[solid.look]);
    part.applyMatrix4(solidMatrix(solid));
    group.parts.push(part);
    group.ids.push(solid.id);
  }
  return [...groups].map(([key, group]) => {
    const geometry = mergeGeometries(group.parts);
    group.parts.forEach((part) => part.dispose());
    if (!geometry) throw new Error(`map "${map.id}": cannot merge the "${key}" boxes`);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return { key, look: group.look, castShadow: group.castShadow, geometry, solidIds: group.ids };
  });
};

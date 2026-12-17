'use client';

import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { MeshStandardMaterial, type Texture } from 'three';
import type { MapDefinition, SolidLook } from '@tactical/shared';
import { buildMapMeshes, type MapMeshGroup } from '@/game/render/mapMesh';
import { createLookTexture } from '@/game/render/textures';

const ROUGHNESS: Readonly<Record<SolidLook, number>> = {
  sand: 1,
  plaster: 0.95,
  concrete: 0.9,
  stone: 0.92,
  woodCrate: 0.85,
  metalCrate: 0.55,
  adobe: 0.97,
  cloth: 1,
  whitewash: 0.9,
  roofTile: 0.85,
  cobble: 0.95,
  shutter: 0.7,
};

const METALNESS: Readonly<Record<SolidLook, number>> = {
  sand: 0,
  plaster: 0,
  concrete: 0,
  stone: 0,
  woodCrate: 0,
  metalCrate: 0.35,
  adobe: 0,
  cloth: 0,
  whitewash: 0,
  roofTile: 0,
  cobble: 0,
  shutter: 0,
};

interface MapResources {
  readonly textures: Texture[];
  readonly materials: Map<SolidLook, MeshStandardMaterial>;
  readonly groups: MapMeshGroup[];
}

/**
 * Renders the static map from the same `MapDefinition` the physics uses (D-011): one merged mesh per look and shadow
 * flag (TASK 015), so the draw calls do not grow with the number of boxes.
 */
export function MapView({ map }: { map: MapDefinition }) {
  const gl = useThree((state) => state.gl);

  const resources = useMemo<MapResources>(() => {
    const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
    const textures: Texture[] = [];
    const materials = new Map<SolidLook, MeshStandardMaterial>();
    const groups = buildMapMeshes(map);
    for (const { look } of groups) {
      if (materials.has(look)) continue;
      const texture = createLookTexture(look, maxAnisotropy);
      textures.push(texture);
      materials.set(look, new MeshStandardMaterial({ map: texture, roughness: ROUGHNESS[look], metalness: METALNESS[look] }));
    }
    return { textures, materials, groups };
  }, [map, gl]);

  useEffect(
    () => () => {
      resources.groups.forEach((g) => g.geometry.dispose());
      resources.materials.forEach((m) => m.dispose());
      resources.textures.forEach((t) => t.dispose());
    },
    [resources],
  );

  return (
    <group name={`map:${map.id}`}>
      {resources.groups.map((group) => (
        <mesh
          key={group.key}
          name={`map-${group.key}`}
          geometry={group.geometry}
          material={resources.materials.get(group.look)}
          castShadow={group.castShadow}
          receiveShadow
        />
      ))}
    </group>
  );
}

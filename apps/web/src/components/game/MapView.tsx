'use client';

import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { MeshStandardMaterial, type BufferGeometry, type Texture } from 'three';
import type { MapDefinition, SolidLook } from '@tactical/shared';
import { createWorldUvBox } from '@/game/render/geometry';
import { createLookTexture, TEXTURE_TILE_METERS } from '@/game/render/textures';

const ROUGHNESS: Readonly<Record<SolidLook, number>> = {
  sand: 1,
  plaster: 0.95,
  concrete: 0.9,
  stone: 0.92,
  woodCrate: 0.85,
  metalCrate: 0.55,
  adobe: 0.97,
  cloth: 1,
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
};

/** Solids that would only waste shadow-map fill rate. */
const NO_SHADOW_CAST = new Set(['ground']);

interface MapResources {
  readonly textures: Texture[];
  readonly materials: Map<SolidLook, MeshStandardMaterial>;
  readonly geometries: Map<string, BufferGeometry>;
}

/** Renders the static map from the same `MapDefinition` the physics uses (D-011). */
export function MapView({ map }: { map: MapDefinition }) {
  const gl = useThree((state) => state.gl);

  const resources = useMemo<MapResources>(() => {
    const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
    const textures: Texture[] = [];
    const materials = new Map<SolidLook, MeshStandardMaterial>();
    const geometries = new Map<string, BufferGeometry>();
    for (const solid of map.solids) {
      if (solid.visible === false) continue;
      if (!materials.has(solid.look)) {
        const texture = createLookTexture(solid.look, maxAnisotropy);
        textures.push(texture);
        materials.set(
          solid.look,
          new MeshStandardMaterial({ map: texture, roughness: ROUGHNESS[solid.look], metalness: METALNESS[solid.look] }),
        );
      }
      geometries.set(
        solid.id,
        createWorldUvBox(solid.size.x, solid.size.y, solid.size.z, TEXTURE_TILE_METERS[solid.look]),
      );
    }
    return { textures, materials, geometries };
  }, [map, gl]);

  useEffect(
    () => () => {
      resources.geometries.forEach((g) => g.dispose());
      resources.materials.forEach((m) => m.dispose());
      resources.textures.forEach((t) => t.dispose());
    },
    [resources],
  );

  return (
    <group name={`map:${map.id}`}>
      {map.solids.filter((solid) => solid.visible !== false).map((solid) => (
        <mesh
          key={solid.id}
          name={solid.id}
          position={[solid.center.x, solid.center.y, solid.center.z]}
          rotation={solid.rotation ? [solid.rotation.x, solid.rotation.y, solid.rotation.z] : [0, 0, 0]}
          geometry={resources.geometries.get(solid.id)}
          material={resources.materials.get(solid.look)}
          castShadow={!NO_SHADOW_CAST.has(solid.id)}
          receiveShadow
        />
      ))}
    </group>
  );
}

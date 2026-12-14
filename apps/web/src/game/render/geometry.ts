import { BoxGeometry } from 'three';

/**
 * Box geometry whose UVs are scaled to world size, so a shared repeating texture keeps the same texel
 * density on every face of every box (no stretching on long walls).
 * BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z (4 vertices each).
 */
export const createWorldUvBox = (sx: number, sy: number, sz: number, tileMeters: number): BoxGeometry => {
  const geometry = new BoxGeometry(sx, sy, sz);
  const uv = geometry.getAttribute('uv');
  const faceScale: ReadonlyArray<readonly [number, number]> = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ];
  for (let face = 0; face < 6; face++) {
    const [u, v] = faceScale[face] ?? [1, 1];
    for (let i = 0; i < 4; i++) {
      const index = face * 4 + i;
      uv.setXY(index, (uv.getX(index) * u) / tileMeters, (uv.getY(index) * v) / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geometry;
};

import { DEFAULT_PHYSICS_CONFIG, type MapBox, type MapDefinition, type Vec3 } from '@tactical/shared';

/**
 * Test helper (TASK 014): a top-down walkability grid of a map's ground floor and walking distances on it.
 * Conservative: a collidable solid blocks a cell when it stands between the step height and the top of a standing
 * player and its footprint, grown by the capsule radius, covers the cell centre. Rotated solids (ramps) block their
 * whole bounding square, so routes over ramps and stairs are not counted — those are checked with real physics.
 */
export interface FloorGrid {
  readonly cell: number;
  readonly minX: number;
  readonly minZ: number;
  readonly cols: number;
  readonly rows: number;
  readonly blocked: Uint8Array;
}

const character = DEFAULT_PHYSICS_CONFIG.character;
/** A standing capsule's top: feet + skin + standing height (BR-005). */
const HEAD = character.standingHeight + 2 * character.skinWidth;

const isWall = (solid: MapBox): boolean => {
  if (solid.collision === false) return false;
  const reach = solid.rotation ? Math.hypot(solid.size.x, solid.size.y, solid.size.z) / 2 : solid.size.y / 2;
  const bottom = solid.center.y - reach;
  const top = solid.center.y + reach;
  return bottom < HEAD && top > character.autostepMaxHeight;
};

export const buildFloorGrid = (map: MapDefinition, cell = 0.25): FloorGrid => {
  const footprintHalf = (s: MapBox) =>
    s.rotation ? { x: Math.hypot(s.size.x, s.size.y, s.size.z) / 2, z: Math.hypot(s.size.x, s.size.y, s.size.z) / 2 } : { x: s.size.x / 2, z: s.size.z / 2 };
  const minX = Math.min(...map.solids.map((s) => s.center.x - footprintHalf(s).x));
  const maxX = Math.max(...map.solids.map((s) => s.center.x + footprintHalf(s).x));
  const minZ = Math.min(...map.solids.map((s) => s.center.z - footprintHalf(s).z));
  const maxZ = Math.max(...map.solids.map((s) => s.center.z + footprintHalf(s).z));
  const cols = Math.ceil((maxX - minX) / cell);
  const rows = Math.ceil((maxZ - minZ) / cell);
  const blocked = new Uint8Array(cols * rows);
  for (const solid of map.solids) {
    if (!isWall(solid)) continue;
    const half = footprintHalf(solid);
    const x0 = solid.center.x - half.x - character.radius;
    const x1 = solid.center.x + half.x + character.radius;
    const z0 = solid.center.z - half.z - character.radius;
    const z1 = solid.center.z + half.z + character.radius;
    const c0 = Math.max(0, Math.floor((x0 - minX) / cell));
    const c1 = Math.min(cols - 1, Math.floor((x1 - minX) / cell));
    const r0 = Math.max(0, Math.floor((z0 - minZ) / cell));
    const r1 = Math.min(rows - 1, Math.floor((z1 - minZ) / cell));
    for (let r = r0; r <= r1; r++) {
      const z = minZ + (r + 0.5) * cell;
      if (z <= z0 || z >= z1) continue;
      for (let c = c0; c <= c1; c++) {
        const x = minX + (c + 0.5) * cell;
        if (x > x0 && x < x1) blocked[r * cols + c] = 1;
      }
    }
  }
  return { cell, minX, minZ, cols, rows, blocked };
};

export const cellOf = (grid: FloorGrid, p: Pick<Vec3, 'x' | 'z'>): number => {
  const c = Math.floor((p.x - grid.minX) / grid.cell);
  const r = Math.floor((p.z - grid.minZ) / grid.cell);
  return c < 0 || r < 0 || c >= grid.cols || r >= grid.rows ? -1 : r * grid.cols + c;
};

export const isFree = (grid: FloorGrid, p: Pick<Vec3, 'x' | 'z'>): boolean => {
  const i = cellOf(grid, p);
  return i >= 0 && grid.blocked[i] === 0;
};

/**
 * Walking distance (m) from `from` to every cell, 8-neighbour Dijkstra (diagonals cost √2 cells and may not cut a
 * blocked corner). Unreachable and blocked cells are Infinity.
 */
export const walkDistances = (grid: FloorGrid, from: Pick<Vec3, 'x' | 'z'>): Float64Array => {
  const dist = new Float64Array(grid.cols * grid.rows).fill(Infinity);
  const start = cellOf(grid, from);
  if (start < 0 || grid.blocked[start]) return dist;
  dist[start] = 0;
  // Binary heap of [distance, cell].
  const heap: [number, number][] = [[0, start]];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l;
        if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i]!, heap[m]!];
        i = m;
      }
    }
    return top;
  };
  const free = (c: number, r: number) => c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.blocked[r * grid.cols + c] === 0;
  while (heap.length > 0) {
    const [d, i] = pop();
    if (d > dist[i]!) continue;
    const c = i % grid.cols;
    const r = (i - c) / grid.cols;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((dr === 0 && dc === 0) || !free(c + dc, r + dr)) continue;
        if (dr !== 0 && dc !== 0 && (!free(c + dc, r) || !free(c, r + dr))) continue;
        const nd = d + (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1) * grid.cell;
        const j = (r + dr) * grid.cols + (c + dc);
        if (nd < dist[j]!) {
          dist[j] = nd;
          push([nd, j]);
        }
      }
    }
  }
  return dist;
};

/** Shortest distance to any free cell inside a box footprint (a bombsite), Infinity if none is reached. */
export const distanceToArea = (grid: FloorGrid, dist: Float64Array, area: { center: Vec3; size: Vec3 }): number => {
  let best = Infinity;
  for (let r = 0; r < grid.rows; r++) {
    const z = grid.minZ + (r + 0.5) * grid.cell;
    if (Math.abs(z - area.center.z) > area.size.z / 2) continue;
    for (let c = 0; c < grid.cols; c++) {
      const x = grid.minX + (c + 0.5) * grid.cell;
      if (Math.abs(x - area.center.x) > area.size.x / 2) continue;
      best = Math.min(best, dist[r * grid.cols + c]!);
    }
  }
  return best;
};

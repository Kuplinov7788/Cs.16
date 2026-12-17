import { describe, expect, it } from 'vitest';
import type { MapBox, Vec3 } from '@tactical/shared';
import { layoutSolids, stairs, stairsNorth, type LayoutPlan, type StairsClimb } from '../src/index.ts';

const plan = (rows: string[]): LayoutPlan => ({
  rows,
  cell: 2,
  originX: -10,
  originZ: 4,
  open: '.',
  blocks: {
    A: { prefix: 'a', height: 3, look: 'plaster', surface: 'concrete' },
    B: { prefix: 'b', height: 5, look: 'adobe', surface: 'concrete' },
  },
});

/** Cells a box covers, as "row,col" (inverse of the plan's coordinates). */
const cellsOf = (box: MapBox, p: LayoutPlan): string[] => {
  const cells: string[] = [];
  const c0 = Math.round((box.center.x - box.size.x / 2 - p.originX) / p.cell);
  const r0 = Math.round((box.center.z - box.size.z / 2 - p.originZ) / p.cell);
  for (let r = 0; r < box.size.z / p.cell; r++) for (let c = 0; c < box.size.x / p.cell; c++) cells.push(`${r0 + r},${c0 + c}`);
  return cells;
};

describe('layout plans (TASK 014, D-039)', () => {
  it('a rectangle of one letter becomes one box at the plan position, standing on the ground', () => {
    const p = plan(['AAB', 'AA.', '...']);
    expect(layoutSolids(p)).toEqual([
      { id: 'a-0-0', center: { x: -8, y: 1.5, z: 6 }, size: { x: 4, y: 3, z: 4 }, look: 'plaster', surface: 'concrete' },
      { id: 'b-0-2', center: { x: -5, y: 2.5, z: 5 }, size: { x: 2, y: 5, z: 2 }, look: 'adobe', surface: 'concrete' },
    ]);
  });

  it('every block cell is covered exactly once and no open cell is', () => {
    const p = plan(['AA.AB', 'A..AB', 'AAAAB', '.BBA.', 'ABBAA']);
    const covered = layoutSolids(p).flatMap((box) => cellsOf(box, p).map((cell) => [cell, box.id[0]] as const));
    const expected = p.rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${r},${c}`, ch.toLowerCase()] as const])));
    expect(covered.map(([cell]) => cell).sort()).toEqual(expected.map(([cell]) => cell).sort());
    for (const [cell, letter] of covered) expect(expected.find(([c]) => c === cell)?.[1], cell).toBe(letter);
    // Greedy, row order: the B column is one box; the A's in column 3 (rows 0–4) are one tall box, taken before the
    // rest of row 2, so 13 A cells make 6 boxes.
    expect(layoutSolids(p).find((b) => b.id === 'b-0-4')?.size).toEqual({ x: p.cell, y: 5, z: 3 * p.cell });
    expect(layoutSolids(p).find((b) => b.id === 'a-0-3')?.size).toEqual({ x: p.cell, y: 3, z: 5 * p.cell });
    expect(layoutSolids(p).filter((b) => b.id[0] === 'a').map((b) => b.id)).toEqual(['a-0-0', 'a-0-3', 'a-1-0', 'a-2-1', 'a-4-0', 'a-4-4']);
  });

  it('a block with a roof gets a slab of the roof look on every box, the same footprint (TASK 015)', () => {
    const p = plan(['AAB', 'AA.']);
    const roofed: LayoutPlan = { ...p, blocks: { ...p.blocks, A: { ...p.blocks.A!, roof: { look: 'stone', thickness: 0.3 } } } };
    expect(layoutSolids(roofed).map((b) => b.id)).toEqual(['a-0-0', 'a-0-0-roof', 'b-0-2']);
    const [house, roof] = layoutSolids(roofed);
    expect(roof).toEqual({ ...house, id: 'a-0-0-roof', look: 'stone', center: { ...house!.center, y: 3 + 0.15 }, size: { ...house!.size, y: 0.3 } });
  });

  it('throws on a ragged plan or an unknown letter', () => {
    expect(() => layoutSolids(plan(['AA', 'A']))).toThrow('row 1 has 1 cells');
    expect(() => layoutSolids(plan(['AX']))).toThrow('unknown cell "X"');
  });
});

describe('stairs (D-023)', () => {
  const spec = { id: 's', x: 3, zFront: -2, width: 3, rise: 2, steps: 6, tread: 0.5, look: 'stone', surface: 'concrete' } as const;
  const boxes = stairsNorth(spec);
  const steps = boxes.filter((b) => b.id !== 's-clip');
  const clip = boxes.find((b) => b.id === 's-clip')!;

  it('visual steps climb towards −Z; only the top one collides; the clip ramp is invisible', () => {
    expect(steps.map((s) => s.id)).toEqual(['s-1', 's-2', 's-3', 's-4', 's-5', 's-6']);
    expect(steps.map((s) => s.collision)).toEqual([false, false, false, false, false, true]);
    steps.forEach((s, i) => {
      expect(s.center.y - s.size.y / 2).toBeCloseTo(0, 9);
      expect(s.center.y + s.size.y / 2).toBeCloseTo(((i + 1) * spec.rise) / spec.steps, 9);
      expect(s.center.z + s.size.z / 2).toBeCloseTo(spec.zFront - i * spec.tread, 9); // front edge
    });
    expect(clip.visible).toBe(false);
    expect(clip.collision).toBeUndefined();
  });

  it('the clip ramp\'s top surface passes through every step\'s front top edge', () => {
    const a = clip.rotation!.x;
    const t = clip.size.y;
    const topAt = (z: number) => {
      const lz = (z - clip.center.z - (t / 2) * Math.sin(a)) / Math.cos(a);
      return clip.center.y + (t / 2) * Math.cos(a) - lz * Math.sin(a);
    };
    steps.forEach((s, i) => expect(topAt(spec.zFront - i * spec.tread), s.id).toBeCloseTo(((i + 1) * spec.rise) / spec.steps, 9));
    expect(topAt(spec.zFront + spec.tread)).toBeCloseTo(0, 9); // starts on the ground one tread in front
  });
});

describe('stairs in every direction (TASK 015)', () => {
  const DIRECTIONS: Record<StairsClimb, { x: number; z: number }> = {
    north: { x: 0, z: -1 },
    south: { x: 0, z: 1 },
    east: { x: 1, z: 0 },
    west: { x: -1, z: 0 },
  };
  /** Euler XYZ, as the physics and the renderer apply it: Rx · Ry · Rz · v. */
  const rotate = (v: Vec3, r: Vec3): Vec3 => {
    let { x, y, z } = v;
    [x, y] = [x * Math.cos(r.z) - y * Math.sin(r.z), x * Math.sin(r.z) + y * Math.cos(r.z)];
    [x, z] = [x * Math.cos(r.y) + z * Math.sin(r.y), -x * Math.sin(r.y) + z * Math.cos(r.y)];
    [y, z] = [y * Math.cos(r.x) - z * Math.sin(r.x), y * Math.sin(r.x) + z * Math.cos(r.x)];
    return { x, y, z };
  };
  const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

  for (const [climb, dir] of Object.entries(DIRECTIONS) as [StairsClimb, { x: number; z: number }][]) {
    it(`${climb}: steps rise away from the front edge, the ramp's top passes through every front edge`, () => {
      const flight = { id: 's', climb, x: 5, z: -3, width: 3, rise: 2, steps: 5, tread: 0.6, look: 'stone', surface: 'concrete' } as const;
      const boxes = stairs(flight);
      const steps = boxes.slice(0, -1);
      const clip = boxes.at(-1)!;
      const along = (p: Vec3) => (p.x - flight.x) * dir.x + (p.z - flight.z) * dir.z;
      const across = (p: Vec3) => (p.x - flight.x) * dir.z - (p.z - flight.z) * dir.x;
      const depth = (b: MapBox) => Math.abs(b.size.x * dir.x + b.size.z * dir.z);
      const span = (b: MapBox) => Math.abs(b.size.x * dir.z + b.size.z * dir.x);
      steps.forEach((step, i) => {
        expect(along(step.center) - depth(step) / 2, `${step.id} front`).toBeCloseTo(i * flight.tread, 9);
        expect(depth(step)).toBeCloseTo(flight.tread, 9);
        expect(span(step)).toBeCloseTo(flight.width, 9);
        expect(across(step.center)).toBeCloseTo(0, 9);
        expect(step.center.y - step.size.y / 2).toBeCloseTo(0, 9);
      });
      expect(steps.map((s) => s.collision)).toEqual([false, false, false, false, true]);
      expect(clip.visible).toBe(false);

      // The ramp's top plane: tilted up towards the climb, through each step's front top edge and the ground one tread out.
      const normal = rotate({ x: 0, y: 1, z: 0 }, clip.rotation!);
      const top = { x: clip.center.x + (normal.x * clip.size.y) / 2, y: clip.center.y + (normal.y * clip.size.y) / 2, z: clip.center.z + (normal.z * clip.size.y) / 2 };
      const offPlane = (p: Vec3) => dot({ x: p.x - top.x, y: p.y - top.y, z: p.z - top.z }, normal);
      expect(normal.y).toBeGreaterThan(0);
      expect(normal.x * dir.x + normal.z * dir.z).toBeLessThan(0); // faces down the slope
      steps.forEach((step, i) => {
        const edge = { x: flight.x + dir.x * i * flight.tread, y: ((i + 1) * flight.rise) / flight.steps, z: flight.z + dir.z * i * flight.tread };
        expect(offPlane(edge), step.id).toBeCloseTo(0, 9);
      });
      expect(offPlane({ x: flight.x - dir.x * flight.tread, y: 0, z: flight.z - dir.z * flight.tread })).toBeCloseTo(0, 9);
      // The ramp runs along the climb, as wide as the steps.
      const length = rotate(dir.x !== 0 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 }, clip.rotation!);
      expect(Math.abs(length.x * dir.z - length.z * dir.x)).toBeCloseTo(0, 9);
      expect(span(clip)).toBeCloseTo(flight.width, 9);
    });
  }

  it('stairsNorth is the north flight with the front edge at zFront', () => {
    const spec = { id: 'n', x: 1, zFront: 2, width: 3, rise: 2, steps: 6, tread: 0.5, look: 'stone', surface: 'concrete' } as const;
    expect(stairsNorth(spec)).toEqual(stairs({ id: 'n', climb: 'north', x: 1, z: 2, width: 3, rise: 2, steps: 6, tread: 0.5, look: 'stone', surface: 'concrete' }));
  });
});

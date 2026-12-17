import type { MapBox, SolidLook, SurfaceMaterial } from '@tactical/shared';

/** What one letter of a layout plan builds: a block of buildings standing on the ground (y = 0). */
export interface LayoutBlock {
  /** Box ids are `<prefix>-<row>-<column>` of the block's north-west cell. */
  readonly prefix: string;
  /** Height above the ground, m. */
  readonly height: number;
  readonly look: SolidLook;
  readonly surface: SurfaceMaterial;
  /**
   * A roof slab of another look on top of every box of this block, the same footprint (TASK 015: tiled roofs). Id
   * `<box id>-roof`. Same footprint, so neighbouring slabs of one block meet without overlapping (no z-fighting).
   */
  readonly roof?: { readonly look: SolidLook; readonly thickness: number };
}

/**
 * A top-down plan of a map (TASK 014, D-039): one character per square cell, row 0 in the north (−Z), column 0 in
 * the west (−X). `open` cells are floor, every other character must be a key of `blocks`.
 */
export interface LayoutPlan {
  readonly rows: readonly string[];
  /** Cell size, m. */
  readonly cell: number;
  /** X of the west edge of column 0. */
  readonly originX: number;
  /** Z of the north edge of row 0. */
  readonly originZ: number;
  readonly open: string;
  readonly blocks: Readonly<Record<string, LayoutBlock>>;
}

/**
 * Turns a plan into boxes: every rectangle of one letter becomes one box (greedy: from the first unused cell in row
 * order, as wide as the letter runs, then as many rows down as the whole span repeats). Deterministic. Throws on a
 * ragged plan or an unknown letter — a broken plan is a programming error, caught by the map tests.
 */
export const layoutSolids = (plan: LayoutPlan): MapBox[] => {
  const width = plan.rows[0]?.length ?? 0;
  plan.rows.forEach((row, r) => {
    if (row.length !== width) throw new Error(`layout row ${r} has ${row.length} cells, expected ${width}`);
    for (const ch of row) {
      if (ch !== plan.open && !Object.hasOwn(plan.blocks, ch)) throw new Error(`layout row ${r}: unknown cell "${ch}"`);
    }
  });
  const used = plan.rows.map(() => new Array<boolean>(width).fill(false));
  const at = (r: number, c: number) => plan.rows[r]?.[c];
  const boxes: MapBox[] = [];
  plan.rows.forEach((row, r) => {
    for (let c = 0; c < width; c++) {
      const ch = row[c];
      if (ch === undefined || ch === plan.open || used[r]![c]) continue;
      let w = 1;
      while (at(r, c + w) === ch && !used[r]![c + w]) w++;
      let h = 1;
      const spanRepeats = (rr: number) => Array.from({ length: w }, (_, k) => at(rr, c + k) === ch && !used[rr]![c + k]).every(Boolean);
      while (r + h < plan.rows.length && spanRepeats(r + h)) h++;
      for (let rr = r; rr < r + h; rr++) for (let k = 0; k < w; k++) used[rr]![c + k] = true;
      const block = plan.blocks[ch]!;
      const id = `${block.prefix}-${r}-${c}`;
      const x = plan.originX + (c + w / 2) * plan.cell;
      const z = plan.originZ + (r + h / 2) * plan.cell;
      boxes.push({
        id,
        center: { x, y: block.height / 2, z },
        size: { x: w * plan.cell, y: block.height, z: h * plan.cell },
        surface: block.surface,
        look: block.look,
      });
      if (block.roof) {
        boxes.push({
          id: `${id}-roof`,
          center: { x, y: block.height + block.roof.thickness / 2, z },
          size: { x: w * plan.cell, y: block.roof.thickness, z: h * plan.cell },
          surface: block.surface,
          look: block.roof.look,
        });
      }
    }
  });
  return boxes;
};

/** Which way a flight of stairs climbs: north is −Z, east is +X (D-008). */
export type StairsClimb = 'north' | 'south' | 'east' | 'west';

const CLIMB: Readonly<Record<StairsClimb, { readonly dx: number; readonly dz: number }>> = {
  north: { dx: 0, dz: -1 },
  south: { dx: 0, dz: 1 },
  east: { dx: 1, dz: 0 },
  west: { dx: -1, dz: 0 },
};

/** A flight of stairs, built the way the genre does it (D-023). */
export interface StairsFlight {
  /** Ids: `<id>-1` … `<id>-<steps>` for the steps, `<id>-clip` for the ramp. */
  readonly id: string;
  readonly climb: StairsClimb;
  /** The middle of the lowest step's front edge, on the ground: the flight climbs from here. */
  readonly x: number;
  readonly z: number;
  /** Across the climb, m. */
  readonly width: number;
  /** Height of the top step (= the floor it leads to), m. */
  readonly rise: number;
  readonly steps: number;
  /** Depth of one step, m. */
  readonly tread: number;
  readonly look: SolidLook;
  readonly surface: SurfaceMaterial;
}

const CLIP_THICKNESS = 0.2;

/**
 * Visual steps plus an invisible clip ramp through their front edges (D-023): Rapier's autostep hitches on every
 * step (BR-003), the ramp carries the player smoothly. Only the top step (flush with the floor above) collides.
 * Built for a climb towards −Z and turned to `climb` (TASK 015): the ramp tilts about X for north/south, about Z for
 * east/west, so its high end is always the far one.
 */
export const stairs = (flight: StairsFlight): MapBox[] => {
  const { dx, dz } = CLIMB[flight.climb];
  const alongX = dx !== 0;
  /** A point `along` metres from the front edge in the climb direction. */
  const at = (along: number, y: number) => ({ x: flight.x + dx * along, y, z: flight.z + dz * along });
  const footprint = (depth: number, height: number) =>
    alongX ? { x: depth, y: height, z: flight.width } : { x: flight.width, y: height, z: depth };
  const riser = flight.rise / flight.steps;
  const steps: MapBox[] = Array.from({ length: flight.steps }, (_, i) => {
    const step = i + 1;
    const height = step * riser;
    return {
      id: `${flight.id}-${step}`,
      center: at((step - 0.5) * flight.tread, height / 2),
      size: footprint(flight.tread, height),
      surface: flight.surface,
      look: flight.look,
      collision: step === flight.steps,
    };
  });
  // From the ground one tread in front of the first step up to the top step's front edge: the line through every
  // step's front top edge. The box hangs below that line by its thickness.
  const run = flight.steps * flight.tread;
  const angle = Math.atan2(flight.rise, run);
  const tilt = { north: { x: angle, y: 0, z: 0 }, south: { x: -angle, y: 0, z: 0 }, east: { x: 0, y: 0, z: angle }, west: { x: 0, y: 0, z: -angle } }[
    flight.climb
  ];
  const clip: MapBox = {
    id: `${flight.id}-clip`,
    center: at(run / 2 - flight.tread + (CLIP_THICKNESS / 2) * Math.sin(angle), flight.rise / 2 - (CLIP_THICKNESS / 2) * Math.cos(angle)),
    size: footprint(Math.hypot(flight.rise, run) + 0.05, CLIP_THICKNESS),
    rotation: tilt,
    surface: flight.surface,
    look: flight.look,
    visible: false,
  };
  return [...steps, clip];
};

/** A flight that climbs towards −Z (TASK 014), `zFront` the lowest step's front edge. */
export interface StairsSpec extends Omit<StairsFlight, 'climb' | 'z'> {
  readonly zFront: number;
}

export const stairsNorth = ({ zFront, ...spec }: StairsSpec): MapBox[] => stairs({ ...spec, climb: 'north', z: zFront });

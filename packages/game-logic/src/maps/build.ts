import type { MapBox, SolidLook, SurfaceMaterial } from '@tactical/shared';

/** What one letter of a layout plan builds: a block of buildings standing on the ground (y = 0). */
export interface LayoutBlock {
  /** Box ids are `<prefix>-<row>-<column>` of the block's north-west cell. */
  readonly prefix: string;
  /** Height above the ground, m. */
  readonly height: number;
  readonly look: SolidLook;
  readonly surface: SurfaceMaterial;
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
      boxes.push({
        id: `${block.prefix}-${r}-${c}`,
        center: {
          x: plan.originX + (c + w / 2) * plan.cell,
          y: block.height / 2,
          z: plan.originZ + (r + h / 2) * plan.cell,
        },
        size: { x: w * plan.cell, y: block.height, z: h * plan.cell },
        surface: block.surface,
        look: block.look,
      });
    }
  });
  return boxes;
};

/** A flight of stairs that climbs towards −Z, built the way the genre does it (D-023). */
export interface StairsSpec {
  /** Ids: `<id>-1` … `<id>-<steps>` for the steps, `<id>-clip` for the ramp. */
  readonly id: string;
  /** Centre X of the flight. */
  readonly x: number;
  /** Z of the front edge of the lowest step (the flight climbs from here towards −Z). */
  readonly zFront: number;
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
 */
export const stairsNorth = (spec: StairsSpec): MapBox[] => {
  const riser = spec.rise / spec.steps;
  const steps: MapBox[] = Array.from({ length: spec.steps }, (_, i) => {
    const step = i + 1;
    const height = step * riser;
    return {
      id: `${spec.id}-${step}`,
      center: { x: spec.x, y: height / 2, z: spec.zFront - (step - 0.5) * spec.tread },
      size: { x: spec.width, y: height, z: spec.tread },
      surface: spec.surface,
      look: spec.look,
      collision: step === spec.steps,
    };
  });
  // From the ground one tread in front of the first step up to the top step's front edge: the line through every
  // step's front top edge.
  const run = spec.steps * spec.tread;
  const angle = Math.atan2(spec.rise, run);
  const start = spec.zFront + spec.tread;
  const clip: MapBox = {
    id: `${spec.id}-clip`,
    center: {
      x: spec.x,
      y: spec.rise / 2 - (CLIP_THICKNESS / 2) * Math.cos(angle),
      z: start - run / 2 - (CLIP_THICKNESS / 2) * Math.sin(angle),
    },
    size: { x: spec.width, y: CLIP_THICKNESS, z: Math.hypot(spec.rise, run) + 0.05 },
    rotation: { x: angle, y: 0, z: 0 },
    surface: spec.surface,
    look: spec.look,
    visible: false,
  };
  return [...steps, clip];
};

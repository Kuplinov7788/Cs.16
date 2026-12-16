/**
 * Layout of a smoke cloud: overlapping puffs in a unit-radius space, so the renderer only scales it by the current
 * cloud radius. Deterministic (same cloud every time), no three.js here, so it is unit-tested.
 */
export interface SmokePuff {
  /** Centre relative to the cloud centre, in cloud radii. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Puff radius, in cloud radii. */
  readonly scale: number;
  /** Brightness variation, 0.85 … 1. */
  readonly shade: number;
}

/** The cloud sits on the ground: its centre is this many cloud radii above the grenade. */
export const SMOKE_CENTRE_LIFT = 0.55;

const fract = (v: number): number => v - Math.floor(v);
/** Small deterministic hash in [0, 1). */
const hash = (i: number, salt: number): number => fract(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);

/**
 * `count` puffs: a golden-spiral spread over a squashed ball (wider than tall), each big enough that neighbours
 * overlap and the cloud has no holes to see through.
 */
export const smokePuffs = (count: number): readonly SmokePuff[] => {
  const puffs: SmokePuff[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = count === 1 ? 0 : 1 - (2 * (i + 0.5)) / count; // -1 … 1
    const ring = Math.sqrt(1 - y * y);
    const angle = i * golden;
    const reach = 0.4 + 0.18 * hash(i, 1);
    puffs.push({
      x: Math.cos(angle) * ring * reach,
      y: y * reach * 0.6,
      z: Math.sin(angle) * ring * reach,
      scale: 0.4 + 0.1 * hash(i, 2),
      shade: 0.85 + 0.15 * hash(i, 3),
    });
  }
  return puffs;
};

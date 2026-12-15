/**
 * Deterministic pseudo-random number in [0, 1) from integers (32-bit integer hash).
 * Client prediction and the authoritative server get the same spread for the same (seed, shot index).
 */
export const hashUnit = (seed: number, index: number, salt: number): number => {
  let h = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

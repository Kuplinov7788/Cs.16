/** Plain 3D vector. Units: metres (see decisions.md D-008). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type ReadonlyVec3 = Readonly<Vec3>;

/** Quaternion (x, y, z, w). */
export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const cloneVec3 = (v: ReadonlyVec3): Vec3 => ({ x: v.x, y: v.y, z: v.z });

export const addVec3 = (a: ReadonlyVec3, b: ReadonlyVec3): Vec3 => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});

export const subVec3 = (a: ReadonlyVec3, b: ReadonlyVec3): Vec3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});

export const scaleVec3 = (v: ReadonlyVec3, s: number): Vec3 => ({ x: v.x * s, y: v.y * s, z: v.z * s });

export const lengthVec3 = (v: ReadonlyVec3): number => Math.hypot(v.x, v.y, v.z);

/** Length on the horizontal (XZ) plane. */
export const horizontalLength = (v: ReadonlyVec3): number => Math.hypot(v.x, v.z);

export const distanceVec3 = (a: ReadonlyVec3, b: ReadonlyVec3): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const lerpVec3 = (a: ReadonlyVec3, b: ReadonlyVec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

export const isFiniteVec3 = (v: ReadonlyVec3): boolean =>
  Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

export const radToDeg = (rad: number): number => (rad * 180) / Math.PI;

/** Moves `current` towards `target` by at most `maxDelta` (never overshoots). */
export const moveTowards = (current: number, target: number, maxDelta: number): number => {
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) return target;
  return current + Math.sign(diff) * maxDelta;
};

/** Wraps an angle to the range (-PI, PI]. */
export const wrapAngle = (angle: number): number => {
  const twoPi = Math.PI * 2;
  let a = angle % twoPi;
  if (a <= -Math.PI) a += twoPi;
  else if (a > Math.PI) a -= twoPi;
  return a;
};

/** Quaternion from Euler angles in XYZ order (same convention as three.js `Euler` default). */
export const quatFromEulerXYZ = (x: number, y: number, z: number): Quat => {
  const c1 = Math.cos(x / 2);
  const c2 = Math.cos(y / 2);
  const c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2);
  const s2 = Math.sin(y / 2);
  const s3 = Math.sin(z / 2);
  return {
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 + s1 * s2 * c3,
    w: c1 * c2 * c3 - s1 * s2 * s3,
  };
};

/** Rotates vector `v` by unit quaternion `q`. */
export const rotateVec3ByQuat = (v: ReadonlyVec3, q: Quat): Vec3 => {
  // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
};

export const IDENTITY_QUAT: Readonly<Quat> = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });

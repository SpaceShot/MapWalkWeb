/**
 * The few pieces of MonoGame's maths (Vector3, Quaternion, Matrix) the model code needs, written to give the same
 * numbers as MonoGame. Plain objects and plain arrays: no three.js here, so `src/core` stays testable in Node.
 *
 * A matrix is 16 numbers in MonoGame's order: M11, M12, M13, M14, M21, ... M44 (row by row). MonoGame multiplies a
 * *row* vector from the left (v * M), so `multiply(a, b)` means "first a, then b".
 *
 *     MonoGame (row vector)          WebGL / three.js (column vector)
 *     p' = p * World                 p' = World * p
 *
 * The two are each other's transpose, and that is the whole trick: the same 16 numbers, read by WebGL in its
 * column-by-column order, ARE the transposed matrix. So a MonoGame matrix goes to a shader unchanged.
 * (glTF files store matrices column by column too, which is why the C# loader copies them across as they are.)
 */
export interface Vec3 { x: number; y: number; z: number }
export interface Quat { x: number; y: number; z: number; w: number }
export type Mat4 = Float64Array;

export const vec3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const quatIdentity = (): Quat => ({ x: 0, y: 0, z: 0, w: 1 });

export function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/**
 * MonoGame's `Quaternion.Slerp`: turns from a to b at an even speed, the short way round (if the two are more than
 * half a turn apart in quaternion space, it flips one), and falls back to a straight blend when they are nearly equal.
 */
export function slerp(a: Quat, b: Quat, amount: number): Quat {
  let dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  let flip = false;
  if (dot < 0) { flip = true; dot = -dot; }
  let wa: number, wb: number;
  if (dot > 0.999999) {
    wa = 1 - amount;
    wb = flip ? -amount : amount;
  } else {
    const angle = Math.acos(dot);
    const inverseSin = 1 / Math.sin(angle);
    wa = Math.sin((1 - amount) * angle) * inverseSin;
    wb = flip ? -Math.sin(amount * angle) * inverseSin : Math.sin(amount * angle) * inverseSin;
  }
  return { x: wa * a.x + wb * b.x, y: wa * a.y + wb * b.y, z: wa * a.z + wb * b.z, w: wa * a.w + wb * b.w };
}

export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

export function mat4(): Mat4 {
  return identity(new Float64Array(16));
}

export function identity(out: Mat4): Mat4 {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

/** `Matrix.CreateScale(s) * Matrix.CreateFromQuaternion(r) * Matrix.CreateTranslation(t)`: scale, then turn, then move. */
export function fromTRS(t: Vec3, r: Quat, s: Vec3, out: Mat4): Mat4 {
  const { x, y, z, w } = r;
  // Matrix.CreateFromQuaternion, row by row.
  const m11 = 1 - 2 * (y * y + z * z), m12 = 2 * (x * y + z * w), m13 = 2 * (z * x - y * w);
  const m21 = 2 * (x * y - z * w), m22 = 1 - 2 * (z * z + x * x), m23 = 2 * (y * z + x * w);
  const m31 = 2 * (z * x + y * w), m32 = 2 * (y * z - x * w), m33 = 1 - 2 * (y * y + x * x);
  // A scale matrix in front multiplies each row by its axis' scale; the translation fills the last row.
  out[0] = m11 * s.x; out[1] = m12 * s.x; out[2] = m13 * s.x; out[3] = 0;
  out[4] = m21 * s.y; out[5] = m22 * s.y; out[6] = m23 * s.y; out[7] = 0;
  out[8] = m31 * s.z; out[9] = m32 * s.z; out[10] = m33 * s.z; out[11] = 0;
  out[12] = t.x; out[13] = t.y; out[14] = t.z; out[15] = 1;
  return out;
}

const product = new Float64Array(16); // reused: skinning multiplies matrices for every bone, every frame

/** `a * b` (first a, then b). `out` may be `a` or `b`. */
export function multiply(a: ArrayLike<number>, b: ArrayLike<number>, out: Mat4): Mat4 {
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[row * 4 + k] ?? 0) * (b[k * 4 + col] ?? 0);
      product[row * 4 + col] = sum;
    }
  out.set(product);
  return out;
}

/** `Vector3.Transform(p, m)`: a point (w = 1) through a matrix. */
export function transformPoint(p: Vec3, m: ArrayLike<number>, offset = 0): Vec3 {
  const e = (i: number): number => m[offset + i] ?? 0;
  return {
    x: p.x * e(0) + p.y * e(4) + p.z * e(8) + e(12),
    y: p.x * e(1) + p.y * e(5) + p.z * e(9) + e(13),
    z: p.x * e(2) + p.y * e(6) + p.z * e(10) + e(14),
  };
}

/** `Vector3.TransformNormal(n, m)`: a direction (w = 0): turned and scaled, not moved. */
export function transformNormal(n: Vec3, m: ArrayLike<number>): Vec3 {
  const e = (i: number): number => m[i] ?? 0;
  return { x: n.x * e(0) + n.y * e(4) + n.z * e(8), y: n.x * e(1) + n.y * e(5) + n.z * e(9), z: n.x * e(2) + n.y * e(6) + n.z * e(10) };
}

export function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v.x, v.y, v.z);
  return length > 0 ? { x: v.x / length, y: v.y / length, z: v.z / length } : { x: 0, y: 0, z: 0 };
}

/**
 * Splits a matrix with no shear back into move, turn and size (what SharpGLTF's `LocalTransform` does for a glTF
 * node given as a matrix). Scale = the length of each row; what is left of the top 3x3 is a pure rotation.
 */
export function decompose(m: ArrayLike<number>): { t: Vec3; r: Quat; s: Vec3 } {
  const e = (i: number): number => m[i] ?? 0;
  const s = { x: Math.hypot(e(0), e(1), e(2)), y: Math.hypot(e(4), e(5), e(6)), z: Math.hypot(e(8), e(9), e(10)) };
  const r11 = e(0) / s.x, r12 = e(1) / s.x, r13 = e(2) / s.x;
  const r21 = e(4) / s.y, r22 = e(5) / s.y, r23 = e(6) / s.y;
  const r31 = e(8) / s.z, r32 = e(9) / s.z, r33 = e(10) / s.z;
  // The inverse of CreateFromQuaternion (the standard "largest component first" method, for accuracy).
  const trace = r11 + r22 + r33;
  let r: Quat;
  if (trace > 0) {
    const k = Math.sqrt(trace + 1) * 2;
    r = { w: k / 4, x: (r23 - r32) / k, y: (r31 - r13) / k, z: (r12 - r21) / k };
  } else if (r11 > r22 && r11 > r33) {
    const k = Math.sqrt(1 + r11 - r22 - r33) * 2;
    r = { w: (r23 - r32) / k, x: k / 4, y: (r12 + r21) / k, z: (r31 + r13) / k };
  } else if (r22 > r33) {
    const k = Math.sqrt(1 + r22 - r11 - r33) * 2;
    r = { w: (r31 - r13) / k, x: (r12 + r21) / k, y: k / 4, z: (r23 + r32) / k };
  } else {
    const k = Math.sqrt(1 + r33 - r11 - r22) * 2;
    r = { w: (r12 - r21) / k, x: (r31 + r13) / k, y: (r23 + r32) / k, z: k / 4 };
  }
  return { t: { x: e(12), y: e(13), z: e(14) }, r, s };
}

/**
 * Which way the player faces, as MapWalk writes it: two angles in radians.
 *
 * - **Yaw** is a compass bearing: 0 faces north (-Z), +90 degrees faces east (+X).
 * - **Pitch** tilts the view: positive looks up.
 *
 * ```
 *             north (-Z)
 *              yaw 0
 *                ^
 *                |
 *  west  -90 <---+---> +90  east (+X)
 *                |
 *                v
 *            180 (south, +Z)
 * ```
 *
 * Pure maths: no three.js, no DOM. Plain `{ x, z }` objects stand in for MonoGame's `Vector2`
 * (whose `.Y` held the world's Z, a classic source of confusion; here the name says Z).
 *
 * C# reference: `Player.Forward`, `Player.Right`, `Player.Look` and `FirstPersonCamera.Update`.
 */

/** A point or direction on the floor: world X and world Z. */
export interface FloorVector {
  readonly x: number;
  readonly z: number;
}

/** A direction in 3D space. */
export interface Vector3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Unit vector on the floor for "straight ahead". yaw 0 -> (0, -1) north; yaw 90 deg -> (1, 0) east. */
export function forward(yaw: number): FloorVector {
  return { x: Math.sin(yaw), z: -Math.cos(yaw) };
}

/** Unit vector on the floor for "to my right". yaw 0 -> (1, 0) east. */
export function right(yaw: number): FloorVector {
  return { x: Math.cos(yaw), z: Math.sin(yaw) };
}

/**
 * The 3D direction the eye looks in. Looking up raises the Y part and shrinks the floor part by
 * cos(pitch), so the vector stays 1 long:
 * ```
 * look = ( sin yaw * cos pitch,   sin pitch,   -cos yaw * cos pitch )
 * ```
 */
export function lookDirection(yaw: number, pitch: number): Vector3Like {
  const cosPitch = Math.cos(pitch);
  return { x: Math.sin(yaw) * cosPitch, y: Math.sin(pitch), z: -Math.cos(yaw) * cosPitch };
}

/**
 * Keeps an angle in -PI..PI so it never grows without limit (MonoGame's `MathHelper.WrapAngle`).
 * Like WrapAngle, exactly -PI becomes PI.
 */
export function wrapAngle(angle: number): number {
  const twoPi = 2 * Math.PI;
  let a = angle % twoPi; // JavaScript's % keeps the sign of the left side, like C#'s
  if (a <= -Math.PI) a += twoPi;
  else if (a > Math.PI) a -= twoPi;
  return a;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Degrees to radians (MonoGame's `MathHelper.ToRadians`). */
export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

import { fromTRS, lerp3, slerp, type Mat4, type Quat, type Vec3 } from "./XnaMath";

/**
 * One bone's pose relative to its parent, kept as its three parts instead of a matrix: a move (translation), a turn
 * (rotation) and a size change (scale). C#: `BoneTransform.cs`.
 * Animation files store these parts, and they blend nicely: you can't average two matrices, but you can average two
 * positions (lerp) and two rotations (slerp).
 */
export interface BoneTransform {
  readonly translation: Vec3;
  readonly rotation: Quat;
  readonly scale: Vec3;
}

export const identityBone = (): BoneTransform =>
  ({ translation: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0, w: 1 }, scale: { x: 1, y: 1, z: 1 } });

/** The matrix that applies scale, then rotation, then translation. */
export function boneMatrix(b: BoneTransform, out: Mat4): Mat4 {
  return fromTRS(b.translation, b.rotation, b.scale, out);
}

/** A pose part of the way from a to b (t = 0..1). */
export function blendBones(a: BoneTransform, b: BoneTransform, t: number): BoneTransform {
  return { translation: lerp3(a.translation, b.translation, t), rotation: slerp(a.rotation, b.rotation, t), scale: lerp3(a.scale, b.scale, t) };
}

import { describe, expect, it } from "vitest";
import { AnimationClip } from "../../../src/core/models/AnimationClip";
import { Animator } from "../../../src/core/models/Animator";
import { identityBone } from "../../../src/core/models/BoneTransform";
import { Skeleton } from "../../../src/core/models/Skeleton";
import { fromTRS, mat4, quatFromAxisAngle, transformPoint } from "../../../src/core/models/XnaMath";

/** The animation maths, checked with tiny hand-made skeletons so every expected number can be worked out on paper. C#: AnimationTests. */
const up = { x: 0, y: 1, z: 0 };
const v = (x: number, y: number, z: number): { x: number; y: number; z: number } => ({ x, y, z });

/** A shoulder at the origin and an elbow 1 unit along +X; both are joints. Inverse bind = inverse of each joint's bind-pose world matrix. */
function twoBoneArm(): Skeleton {
  const nodes = [
    { name: "shoulder", parent: -1, rest: identityBone() },
    { name: "elbow", parent: 0, rest: { ...identityBone(), translation: v(1, 0, 0) } },
  ];
  return new Skeleton(nodes, [0, 1], [mat4(), fromTRS(v(-1, 0, 0), { x: 0, y: 0, z: 0, w: 1 }, v(1, 1, 1), mat4())]);
}

function skin(skeleton: Skeleton, pose = skeleton.restPose()): Float64Array {
  const out = new Float64Array(skeleton.joints.length * 16);
  skeleton.computeSkin(pose, skeleton.makeWorldScratch(), out);
  return out;
}

describe("tracks (C#: AnimationTests)", () => {
  it("between two keys, interpolates", () => {
    const track = AnimationClip.vector3Track([0, 2], [v(0, 0, 0), v(4, 0, 0)]);
    expect(track.sample(0.5).x).toBeCloseTo(1, 4);
    expect(track.sample(1).x).toBeCloseTo(2, 4);
  });

  it("before the first and after the last key, holds", () => {
    const track = AnimationClip.vector3Track([1, 2], [v(1, 1, 1), v(3, 3, 3)]);
    expect(track.sample(0)).toEqual(v(1, 1, 1));
    expect(track.sample(5)).toEqual(v(3, 3, 3));
  });

  it("STEP interpolation jumps at each key", () => {
    const track = AnimationClip.vector3Track([0, 1], [v(0, 0, 0), v(1, 1, 1)], true);
    expect(track.sample(0.99)).toEqual(v(0, 0, 0));
    expect(track.sample(1)).toEqual(v(1, 1, 1));
  });

  it("a rotation track halfway is half the turn", () => {
    const track = AnimationClip.rotationTrack([0, 1], [{ x: 0, y: 0, z: 0, w: 1 }, quatFromAxisAngle(up, Math.PI / 2)]);
    const half = track.sample(0.5), expected = quatFromAxisAngle(up, Math.PI / 4);
    expect(Math.abs(half.x * expected.x + half.y * expected.y + half.z * expected.z + half.w * expected.w)).toBeCloseTo(1, 4);
  });
});

describe("skinning (C#: AnimationTests)", () => {
  it("in the bind pose, every skin matrix is the identity (at rest, nothing moves)", () => {
    const s = skin(twoBoneArm());
    for (let j = 0; j < 2; j++) [...mat4()].forEach((e, i) => { expect(s[j * 16 + i]).toBeCloseTo(e, 4); });
  });

  it("when the parent turns, the child turns with it", () => {
    // Turn the shoulder 90 degrees about Y: a point on the forearm at (1.5, 0, 0) swings round to (0, 0, -1.5).
    const skeleton = twoBoneArm();
    const pose = skeleton.restPose();
    pose[0] = { ...identityBone(), rotation: quatFromAxisAngle(up, Math.PI / 2) };
    const point = transformPoint(v(1.5, 0, 0), skin(skeleton, pose), 16);
    expect(point.x).toBeCloseTo(0, 4);
    expect(point.y).toBeCloseTo(0, 4);
    expect(point.z).toBeCloseTo(-1.5, 4);
  });
});

describe("animator (C#: AnimationTests)", () => {
  const still = (name: string, y: number): AnimationClip =>
    new AnimationClip(name, [{ node: 1, translation: AnimationClip.vector3Track([0, 1], [v(1, y, 0), v(1, y, 0)]), rotation: undefined, scale: undefined }]);

  it("after the fade, shows only the new clip (halfway, half of each)", () => {
    const animator = new Animator(twoBoneArm());
    animator.play(still("up", 1));
    animator.update(0.1);
    animator.play(still("down", -1));
    animator.update(Animator.fadeSeconds / 2);
    const halfway = animator.pose[1]?.translation.y;
    animator.update(Animator.fadeSeconds);
    expect(halfway).toBeCloseTo(0, 4);
    expect(animator.pose[1]?.translation.y).toBeCloseTo(-1, 4);
  });

  it("past the end, loops the clip", () => {
    const clip = new AnimationClip("move", [{ node: 1, translation: AnimationClip.vector3Track([0, 1], [v(0, 0, 0), v(2, 0, 0)]), rotation: undefined, scale: undefined }]);
    const animator = new Animator(twoBoneArm());
    animator.play(clip);
    animator.update(1.25);
    expect(animator.time).toBeCloseTo(0.25, 4);
    expect(animator.pose[1]?.translation.x).toBeCloseTo(0.5, 4);
  });
});


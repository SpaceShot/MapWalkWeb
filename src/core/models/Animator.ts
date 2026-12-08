import type { AnimationClip } from "./AnimationClip";
import { blendBones, type BoneTransform } from "./BoneTransform";
import type { Skeleton } from "./Skeleton";

const f = Math.fround; // the C# Animator keeps its clock in float

/**
 * Plays clips on one character: keeps the clip time, loops it, and cross-fades when the clip changes (for
 * `fadeSeconds` both poses are sampled and blended, so Idle melts into Walk instead of snapping). C#: `Animator.cs`.
 * Each character gets its own Animator; they share the Skeleton and clips.
 *
 * three.js has its own animation system (AnimationMixer, with crossFadeTo); we port the C# one instead, so the poses
 * are the C# game's to the last decimal and the maths can be tested in Node. HOW-IT-WORKS compares the two.
 */
export class Animator {
  static readonly fadeSeconds = f(0.25);

  private readonly poseValue: BoneTransform[];
  private readonly fromPose: BoneTransform[];
  private from: AnimationClip | undefined;
  private fromTime = 0;
  private fade = 1; // 1 = fully on the current clip
  private clipValue: AnimationClip | undefined;
  private timeValue = 0;

  /** Clip playback speed (1 = as authored). */
  speed = 1;

  constructor(private readonly skeleton: Skeleton) {
    this.poseValue = skeleton.restPose();
    this.fromPose = skeleton.restPose();
  }

  get clip(): AnimationClip | undefined { return this.clipValue; }
  get time(): number { return this.timeValue; }

  /** The last pose computed by `update`, one entry per skeleton node. */
  get pose(): readonly BoneTransform[] { return this.poseValue; }

  play(clip: AnimationClip): void {
    if (clip === this.clipValue) return;
    [this.from, this.fromTime] = [this.clipValue, this.timeValue];
    this.clipValue = clip;
    this.timeValue = 0;
    this.fade = this.from === undefined ? 1 : 0;
  }

  update(seconds: number): void {
    const clip = this.clipValue;
    if (!clip) return;
    this.timeValue = loop(f(this.timeValue + f(seconds * this.speed)), clip.duration);
    this.reset(this.poseValue);
    clip.sample(this.timeValue, this.poseValue);

    if (this.fade < 1 && this.from) {
      this.fade = Math.min(1, f(this.fade + f(seconds / Animator.fadeSeconds)));
      this.fromTime = loop(f(this.fromTime + f(seconds * this.speed)), this.from.duration);
      this.reset(this.fromPose);
      this.from.sample(this.fromTime, this.fromPose);
      for (let i = 0; i < this.poseValue.length; i++)
        this.poseValue[i] = blendBones(this.fromPose[i] as BoneTransform, this.poseValue[i] as BoneTransform, this.fade);
    }
  }

  private reset(pose: BoneTransform[]): void {
    this.skeleton.nodes.forEach((node, i) => { pose[i] = node.rest; });
  }
}

function loop(time: number, duration: number): number {
  return duration <= 0 ? 0 : f(time % duration);
}

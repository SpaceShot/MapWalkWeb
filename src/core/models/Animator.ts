import type { AnimationClip } from "./AnimationClip";
import { blendBones, type BoneTransform } from "./BoneTransform";
import type { Skeleton } from "./Skeleton";

const f = Math.fround; // the C# Animator keeps its clock in float

/**
 * Plays clips on one character: keeps the clip time, loops it (or plays it once and holds the last frame), and cross-fades when the clip changes (for
 * `fadeSeconds` both poses are sampled and blended, so Idle melts into Walk instead of snapping). C#: `Animator.cs`.
 * Each character gets its own Animator; they share the Skeleton and clips.
 *
 * three.js has its own animation system (AnimationMixer, with crossFadeTo); we port the C# one instead, so the poses
 * can be compared with the C# game's, and the maths can be tested in Node. HOW-IT-WORKS compares the two.
 */
export class Animator {
  static readonly fadeSeconds = f(0.25);

  private readonly poseValue: BoneTransform[];
  private readonly fromPose: BoneTransform[];
  private from: AnimationClip | undefined;
  private fromTime = 0;
  private loops = true;
  private fromLoops = true;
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

  /** True once a clip that doesn't loop has reached its last frame. */
  get finished(): boolean { return this.clipValue !== undefined && !this.loops && this.timeValue >= this.clipValue.duration; }

  /** `loop` false: play once, then hold the last frame. */
  play(clip: AnimationClip, loop = true): void {
    if (clip === this.clipValue) return;
    [this.from, this.fromTime, this.fromLoops] = [this.clipValue, this.timeValue, this.loops];
    [this.clipValue, this.loops] = [clip, loop];
    this.timeValue = 0;
    this.fade = this.from === undefined ? 1 : 0;
  }

  update(seconds: number): void {
    const clip = this.clipValue;
    if (!clip) return;
    this.timeValue = advance(f(this.timeValue + f(seconds * this.speed)), clip.duration, this.loops);
    this.reset(this.poseValue);
    clip.sample(this.timeValue, this.poseValue);

    if (this.fade < 1 && this.from) {
      this.fade = Math.min(1, f(this.fade + f(seconds / Animator.fadeSeconds)));
      this.fromTime = advance(f(this.fromTime + f(seconds * this.speed)), this.from.duration, this.fromLoops);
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

function advance(time: number, duration: number, loop: boolean): number {
  if (duration <= 0) return 0;
  return loop ? f(time % duration) : Math.min(time, duration);
}

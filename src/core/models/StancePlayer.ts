import type { AnimationClip } from "./AnimationClip";
import { Animator } from "./Animator";
import type { BoneTransform } from "./BoneTransform";
import type { ModelData } from "./ModelData";
import type { Skeleton } from "./Skeleton";

const f = Math.fround;

/** One way to carry yourself: how to stand, how to walk, and (if there is another way) the clip that changes to it. C#: `Stance`. */
export interface Stance {
  readonly idle: AnimationClip | undefined;
  readonly walk: AnimationClip | undefined;
  readonly change: AnimationClip | undefined; // C#: Switch, a reserved word here
}

/**
 * The stances in a model file, found by the names of its clips. Every character has "idle" and "walk". A second set, say
 * "idle-sling" and "walk-sling", counts if there are clips to get there and back: "switch-to-sling", and another
 * "switch-to-" for the way back to the first. C#: `Stance.Find`.
 */
export function findStances(model: ModelData): Stance[] {
  const idle = model.findClip("idle"), walk = model.findClip("walk");
  const idlePrefix = "idle-", switchPrefix = "switch-to-";
  const starting = (prefix: string): AnimationClip[] => [...model.clips.values()].filter((c) => c.name.startsWith(prefix));
  const [otherIdle] = starting(idlePrefix);
  if (otherIdle) {
    const other = otherIdle.name.slice(idlePrefix.length);
    const there = starting(switchPrefix).find((c) => c.name === switchPrefix + other);
    const back = starting(switchPrefix).find((c) => c !== there);
    if (there && back) return [{ idle, walk, change: there }, { idle: otherIdle, walk: model.findClip("walk-" + other), change: back }];
  }
  return [{ idle, walk, change: undefined }];
}

/**
 * Chooses the clip for one character: "walk" while it walks, "idle" while it stands. If its model has two stances, it uses
 * a pause to change from one to the other, but only a pause long enough to finish in. C#: `StancePlayer.cs`.
 * ```
 *   idle / walk  --- a long pause: switch-to-sling --->  idle-sling / walk-sling
 *                <-- the next one: switch-to-bow -------
 * ```
 * For the eye only: the rules don't know which weapon a character holds. (Once that matters, it belongs in the game state,
 * next to Wanderer, and this class would be told instead of deciding.)
 */
export class StancePlayer {
  /**
   * A pause must be this much longer than the switch. Small on purpose: wanderers pause only about twice a minute, and
   * every second asked for here is a pause in which nothing happens.
   */
  static readonly spareSeconds = f(0.1);

  private readonly animator: Animator;
  private currentValue = 0;
  private switchingValue = false;
  private hadItsTurn = false; // one switch per pause

  constructor(skeleton: Skeleton, private readonly stances: readonly Stance[]) {
    this.animator = new Animator(skeleton);
  }

  /** Which of the stances it is in: 0 or 1. Changes when the switch is done. */
  get current(): number { return this.currentValue; }
  get switching(): boolean { return this.switchingValue; }
  get pose(): readonly BoneTransform[] { return this.animator.pose; }
  get clip(): AnimationClip | undefined { return this.animator.clip; }

  /** `standsFor`: how many more seconds it will stand still (0 if it doesn't). */
  update(walking: boolean, standsFor: number, seconds: number): void {
    if (this.switchingValue && (walking || this.animator.finished)) {
      this.currentValue = 1 - this.currentValue;
      this.switchingValue = false;
    }
    if (walking) this.hadItsTurn = false;

    const stance = this.stances[this.currentValue], change = stance?.change;
    if (!walking && !this.switchingValue && !this.hadItsTurn && change && standsFor >= f(change.duration + StancePlayer.spareSeconds)) {
      this.switchingValue = this.hadItsTurn = true;
      this.animator.play(change, false);
    } else if (!this.switchingValue) {
      const clip = walking ? stance?.walk : stance?.idle;
      if (clip) this.animator.play(clip);
    }
    this.animator.update(seconds);
  }
}

import type { BoneTransform } from "./BoneTransform";
import { lerp3, slerp, type Quat, type Vec3 } from "./XnaMath";

/**
 * Keyframes for one value over time: sorted times (seconds) and a value at each. C#: `Track<T>`.
 * Between two keys the value is interpolated; before the first or after the last it holds.
 */
export class Track<T> {
  constructor(
    readonly times: Float32Array, // float, as in the file and the C# code, so a time lands "exactly on a key" the same way
    readonly values: readonly T[],
    private readonly step: boolean,
    private readonly interpolate: (a: T, b: T, t: number) => T,
  ) {}

  get duration(): number {
    return this.times.length === 0 ? 0 : (this.times[this.times.length - 1] ?? 0);
  }

  sample(time: number): T {
    const times = this.times, last = times.length - 1;
    const first = this.values[0] as T;
    if (time <= (times[0] ?? 0) || times.length === 1) return first;
    if (time >= (times[last] ?? 0)) return this.values[last] as T;

    // Find the pair of keys around this time. Binary search (C#: Array.BinarySearch): clips can have hundreds of keys.
    let low = 0, high = last;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const t = times[middle] ?? 0;
      if (t === time) return this.values[middle] as T; // exactly on a key
      if (t < time) low = middle + 1;
      else high = middle - 1;
    }
    const next = low, previous = next - 1; // `next` is the first key after `time`
    if (this.step) return this.values[previous] as T; // STEP interpolation: jump, don't slide
    const t0 = times[previous] ?? 0, t1 = times[next] ?? 0;
    const t = Math.fround((time - t0) / (t1 - t0));
    return this.interpolate(this.values[previous] as T, this.values[next] as T, t);
  }
}

/** What one clip does to one node. Any part can be missing: that part stays at rest. C#: `NodeTrack`. */
export interface NodeTrack {
  readonly node: number;
  readonly translation: Track<Vec3> | undefined;
  readonly rotation: Track<Quat> | undefined;
  readonly scale: Track<Vec3> | undefined;
}

/** A named animation ("walk", "idle"...): tracks for the nodes it moves. C#: `AnimationClip.cs`. */
export class AnimationClip {
  readonly duration: number;

  constructor(readonly name: string, readonly tracks: readonly NodeTrack[]) {
    this.duration = tracks.length === 0 ? 0 :
      Math.max(...tracks.map((t) => Math.max(t.translation?.duration ?? 0, t.rotation?.duration ?? 0, t.scale?.duration ?? 0)));
  }

  /**
   * Writes the clip's pose at `time` into `pose` (one entry per node). Nodes the clip doesn't animate keep whatever
   * `pose` already holds (normally rest).
   */
  sample(time: number, pose: BoneTransform[]): void {
    for (const track of this.tracks) {
      const current = pose[track.node];
      if (!current) continue;
      pose[track.node] = {
        translation: track.translation?.sample(time) ?? current.translation,
        rotation: track.rotation?.sample(time) ?? current.rotation,
        scale: track.scale?.sample(time) ?? current.scale,
      };
    }
  }

  static vector3Track(times: ArrayLike<number>, values: readonly Vec3[], step = false): Track<Vec3> {
    return new Track(Float32Array.from(times), values, step, lerp3);
  }

  /** Rotations use slerp (spherical interpolation): it turns at an even speed and keeps the quaternion unit length. */
  static rotationTrack(times: ArrayLike<number>, values: readonly Quat[], step = false): Track<Quat> {
    return new Track(Float32Array.from(times), values, step, slerp);
  }
}

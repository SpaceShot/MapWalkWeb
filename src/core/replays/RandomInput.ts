import { DotNetRandom } from "../DotNetRandom";
import { NoInput, type PlayerInput } from "../world/PlayerInput";
import type { InputSource } from "./InputSource";
import { FramesPerSecond } from "./Replay";

const f = Math.fround;

/**
 * A "monkey": presses random keys and wiggles the mouse, like a cat on the keyboard. C#: `RandomInput.cs`. QA teams
 * call this monkey testing; it finds the crashes and stuck states nobody thought to script.
 *
 * It holds each choice for a random half second to two seconds (a person doesn't change keys every frame), and it's
 * seeded: the same seed makes the same monkey, in C# and here. Finishes after `frames` frames.
 */
export class RandomInput implements InputSource {
  private readonly random: DotNetRandom;
  private played = 0;
  private holdFrames = 0;
  private current = NoInput;

  constructor(seed: number, private readonly frames: number) {
    this.random = new DotNetRandom(seed);
  }

  get isFinished(): boolean { return this.played >= this.frames; }

  nextFrame(): PlayerInput {
    if (this.isFinished) return NoInput;
    this.played++;

    const random = this.random;
    if (this.holdFrames-- <= 0) {
      this.holdFrames = random.nextRange(FramesPerSecond / 2, FramesPerSecond * 2);
      // The draws must stay in this order: it's the C# one.
      this.current = {
        forward: Math.min(1, random.nextRange(-1, 3)), // -1, 0, 1 or 2: forward more often than back
        strafe: random.nextRange(-1, 2),
        turn: random.nextRange(-1, 2),
        lookYaw: f(f(random.nextSingle() - 0.5) * f(0.02)), // a gentle mouse drift
        lookPitch: f(f(random.nextSingle() - 0.5) * f(0.01)),
        run: random.nextMax(4) === 0,
        act: false,
      };
    }

    // Space is a key press, not a held key: tap it now and then.
    return random.nextMax(40) === 0 ? { ...this.current, act: true } : this.current;
  }
}

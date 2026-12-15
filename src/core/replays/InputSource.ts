import { NoInput, type PlayerInput } from "../world/PlayerInput";
import type { Replay } from "./Replay";

/**
 * Anything that can say what the player does next frame. C#: `IInputSource`. The game asks its source once per frame
 * and hands the answer to `player.apply`; it doesn't care who's playing:
 * ```
 *   KeyboardMouseInput   a person at the keyboard (in src/game: it reads devices)
 *   ReplayInput          frames read back from a replay file
 *   RecordingInput       wraps another source and writes down every frame it passes on
 *   RandomInput          a "monkey" pressing random keys
 * ```
 */
export interface InputSource {
  /** The input for the next frame. */
  nextFrame(): PlayerInput;
  /** True when there's nothing more to play (a replay ran out). A person never finishes. */
  readonly isFinished: boolean;
}

/** Plays a replay's frames back in order, then reports `isFinished`. */
export class ReplayInput implements InputSource {
  private next = 0;

  constructor(private readonly replay: Replay) {}

  get isFinished(): boolean { return this.next >= this.replay.frames.length; }

  nextFrame(): PlayerInput {
    return this.replay.frames[this.next++] ?? NoInput;
  }
}

/** Passes another source's input through unchanged, and adds each frame to a replay on the way (a "decorator"). */
export class RecordingInput implements InputSource {
  constructor(private readonly inner: InputSource, private readonly recording: Replay) {}

  get isFinished(): boolean { return this.inner.isFinished; }

  nextFrame(): PlayerInput {
    const input = this.inner.nextFrame();
    this.recording.frames.push(input);
    return input;
  }
}

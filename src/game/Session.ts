import { RecordingInput, ReplayInput, type InputSource } from "../core/replays/InputSource";
import { RandomInput } from "../core/replays/RandomInput";
import { Replay } from "../core/replays/Replay";
import { describeState, findDifference, replayStateOf, type ReplayState } from "../core/replays/ReplayState";
import type { GameWorld } from "../core/world/GameWorld";

/**
 * Who is playing the current dungeon, and on which clock. In C# these are a few fields of `Game1` (`_input`,
 * `_recording`, `FixedTimestep`).
 * ```
 *   kind      who plays                          clock
 *   play      the keyboard and mouse             real time: however long the frame took
 *   record    the same, every frame kept         fixed: exactly 1/60 s a step
 *   replay    a file                             fixed
 *   soak      a monkey that never tires          fixed, as fast as the machine can go
 * ```
 */
export class Session {
  private constructor(readonly kind: "play" | "record" | "replay" | "soak", readonly input: InputSource, readonly replay?: Replay) {}

  static play(person: InputSource): Session {
    return new Session("play", person);
  }

  static record(person: InputSource, world: GameWorld): Session {
    const recording = Replay.startRecording(world);
    return new Session("record", new RecordingInput(person, recording), recording);
  }

  static playBack(replay: Replay): Session {
    return new Session("replay", new ReplayInput(replay), replay);
  }

  static soak(): Session {
    return new Session("soak", new RandomInput(1, Number.POSITIVE_INFINITY));
  }

  get fixedTimestep(): boolean { return this.kind !== "play"; }
}

/** How a replay went: did it end where it was recorded? C#: `Game1.CheckReplayEnd`. */
export interface ReplayVerdict { readonly ok: boolean; readonly text: string }

export function checkReplayEnd(replay: Replay, world: GameWorld): ReplayVerdict {
  const actual: ReplayState = replayStateOf(world);
  if (!replay.end) return { ok: true, text: `Replay finished ${describeState(actual)} (no end was recorded to compare with).` };
  const difference = findDifference(replay.end, actual);
  return difference === undefined
    ? { ok: true, text: `Replay OK: ended where it was recorded (${describeState(actual)}).` }
    : { ok: false, text: `Replay DIFFERENT: ${difference}.` };
}

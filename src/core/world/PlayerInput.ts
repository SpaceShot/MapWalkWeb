/**
 * What the player wants to do this frame, as plain numbers: no keys, no mouse. C#: `PlayerInput.cs`.
 *
 * The keyboard and mouse are turned into one of these (`game/KeyboardMouseInput.ts`), and a replay file is just a
 * list of them. The player only ever sees a PlayerInput, so it can't tell who is playing:
 * ```
 *   keyboard + mouse --+
 *   replay file -------+--> PlayerInput --> player.apply(input, seconds)
 *   test script -------+
 * ```
 * It stores *intent* ("walk forward", "turn 0.01 radians"), not keys ("W is down"), so a replay still works after
 * someone rebinds the keys or changes the mouse speed. And because it's only numbers, a file recorded in the browser
 * plays in the C# game, and the other way round.
 */
export interface PlayerInput {
  /** 1 = walk forward, -1 = back, 0 = neither. */
  readonly forward: number;
  /** 1 = step right, -1 = step left. */
  readonly strafe: number;
  /** 1 = turn right, -1 = turn left, at `Tuning.keyTurnSpeed` (the arrow keys). */
  readonly turn: number;
  /** An extra turn this frame, in radians (the mouse, already scaled by its speed setting). A 32-bit float. */
  readonly lookYaw: number;
  /** Look up (+) or down (-) this frame, in radians (the mouse, after "invert Y"). A 32-bit float. */
  readonly lookPitch: number;
  /** Run instead of walk (Shift). */
  readonly run: boolean;
  /** The action key went down this frame (Space): use the thing in front of me. */
  readonly act: boolean;
}

/** Standing still, touching nothing. C#: `PlayerInput.None`. Spread it to say only what differs: `{ ...NoInput, forward: 1 }`. */
export const NoInput: PlayerInput = { forward: 0, strafe: 0, turn: 0, lookYaw: 0, lookPitch: 0, run: false, act: false };

/** C# compares record structs by value; JavaScript compares objects by reference, so we compare the fields. */
export function sameInput(a: PlayerInput, b: PlayerInput): boolean {
  return a.forward === b.forward && a.strafe === b.strafe && a.turn === b.turn && a.lookYaw === b.lookYaw &&
    a.lookPitch === b.lookPitch && a.run === b.run && a.act === b.act;
}

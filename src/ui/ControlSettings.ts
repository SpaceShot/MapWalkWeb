/**
 * Player preferences for controls. One object lives in the game and the input code reads it every
 * frame, so a change takes effect at once. Later (step W8) it is saved in the browser's localStorage.
 *
 * C# reference: `src/MapWalk/UI/ControlSettings.cs`.
 */
export class ControlSettings {
  /**
   * True: pushing the mouse forward (up) looks down, like a flight stick.
   * False: pushing the mouse up looks up. Inverted is MapWalk's default.
   */
  invertMouseY = true;

  /** The camera bobs gently while walking; a comfort setting (used from step W5). */
  headBob = true;

  /** Radians of turn per pixel of mouse movement. */
  mouseSensitivity = 0.0025;
}

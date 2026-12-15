import type { InputSource } from "../core/replays/InputSource";
import type { PlayerInput } from "../core/world/PlayerInput";
import type { ControlSettings } from "../ui/ControlSettings";
import type { Keyboard } from "./Keyboard";
import type { PointerLook } from "./PointerLook";

const f = Math.fround; // a PlayerInput holds 32-bit floats, as in C#, so a saved recording loses nothing

/**
 * A person playing: reads the keyboard and mouse and turns them into a PlayerInput. C#: `KeyboardMouseInput.cs` (until
 * step W9: `PlayerController`). It only *describes* what the player wants; `player.apply` does it. So this is the one
 * place that knows about keys and the mouse, and a replay or a test can stand in for it (InputSource).
 *
 * The C# version measures the mouse's distance from the window centre and puts it back each frame
 * (`Mouse.SetPosition`). A web page can't move the cursor; Pointer Lock gives us the movement directly.
 */
export class KeyboardMouseInput implements InputSource {
  constructor(private readonly settings: ControlSettings, private readonly keys: Keyboard, private readonly mouse: PointerLook) {}

  readonly isFinished = false; // a person can always press another key

  nextFrame(): PlayerInput {
    const { settings } = this;
    const down = (...codes: string[]): number => (codes.some((code) => this.keys.isDown(code)) ? 1 : 0);
    const { dx, dy } = this.mouse.takeMovement();
    return {
      // WASD and Up/Down walk; Left/Right turn.
      forward: down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown"),
      strafe: down("KeyD") - down("KeyA"),
      turn: down("ArrowRight") - down("ArrowLeft"),
      lookYaw: f(dx * settings.mouseSensitivity),
      // Screen y grows downward, so moving the mouse up gives a negative dy.
      // Normal: mouse up looks up (pitch increases), so negate dy. Inverted: use dy as it is.
      lookPitch: f((settings.invertMouseY ? dy : -dy) * settings.mouseSensitivity),
      run: down("ShiftLeft", "ShiftRight") === 1,
      act: this.keys.pressed("Space"), // only the frame it goes down
    };
  }
}

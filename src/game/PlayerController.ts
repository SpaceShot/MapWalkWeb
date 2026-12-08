import type { ActionResult, Player } from "../core/world/Player";
import { Tuning } from "../core/world/Tuning";
import type { ControlSettings } from "../ui/ControlSettings";
import type { Keyboard } from "./Keyboard";
import type { PointerLook } from "./PointerLook";

/**
 * Reads the keyboard and mouse and turns them into Player commands (look, move, act). C#: `PlayerController.cs`.
 * Keeping input here means the Player could just as well be driven by a network message.
 *
 * The C# version measures the mouse's distance from the window centre and puts it back each frame
 * (`Mouse.SetPosition`). A web page can't move the cursor; Pointer Lock gives us the movement directly.
 */
export class PlayerController {
  constructor(private readonly settings: ControlSettings, private readonly keys: Keyboard, private readonly mouse: PointerLook) {}

  /** Returns what the action key did this frame, or undefined if it wasn't pressed. */
  update(player: Player, seconds: number): ActionResult | undefined {
    const { keys, settings } = this;
    const { dx, dy } = this.mouse.takeMovement();
    // Screen y grows downward, so moving the mouse up gives a negative dy.
    // Normal: mouse up looks up (pitch increases), so negate dy. Inverted: use dy as it is.
    player.look(dx * settings.mouseSensitivity, (settings.invertMouseY ? dy : -dy) * settings.mouseSensitivity);

    // Arrow keys turn too.
    let turn = 0;
    if (keys.isDown("ArrowLeft")) turn -= 1;
    if (keys.isDown("ArrowRight")) turn += 1;
    player.look(turn * Tuning.keyTurnSpeed * seconds, 0);

    // WASD (and Up/Down arrows) walk relative to where the player faces.
    const f = player.forward, r = player.right;
    let x = 0, z = 0;
    if (keys.isDown("KeyW") || keys.isDown("ArrowUp")) { x += f.x; z += f.z; }
    if (keys.isDown("KeyS") || keys.isDown("ArrowDown")) { x -= f.x; z -= f.z; }
    if (keys.isDown("KeyD")) { x += r.x; z += r.z; }
    if (keys.isDown("KeyA")) { x -= r.x; z -= r.z; }
    const length = Math.hypot(x, z);
    if (length > 0) {
      const speed = keys.isDown("ShiftLeft") || keys.isDown("ShiftRight") ? Tuning.runSpeed : Tuning.walkSpeed;
      // Normalize so walking diagonally isn't faster than walking straight.
      player.move({ x: (x / length) * speed * seconds, z: (z / length) * speed * seconds });
    }

    return keys.pressed("Space") ? player.act() : undefined;
  }
}

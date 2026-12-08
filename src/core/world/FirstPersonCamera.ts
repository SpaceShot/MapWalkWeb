import type { FloorVector, Vector3Like } from "../Facing";
import { lookDirection } from "../Facing";
import type { Player } from "./Player";
import { Tuning } from "./Tuning";
import { WorldUnits } from "./WorldUnits";

/**
 * Turns the player's position and facing into where the camera is and what it looks at. C#: `FirstPersonCamera.cs`.
 * The player owns position, yaw and pitch; the camera only adds a visual head bob while walking.
 * With `overhead` on (F2, a debug aid) it hovers above the player, looking down.
 *
 * C# builds the View matrix with `Matrix.CreateLookAt(eye, target, Up)`. Core code here stays free of three.js,
 * so it returns eye and target, and the game hands them to `camera.position` and `camera.lookAt`, which is
 * three's CreateLookAt.
 */
export class FirstPersonCamera {
  overhead = false;
  eye: Vector3Like = { x: 0, y: 0, z: 0 };
  target: Vector3Like = { x: 0, y: 0, z: -1 };

  /** The head bob's offset from the eye's resting place this frame (world units). Zero when standing still. */
  bobOffset: Vector3Like = { x: 0, y: 0, z: 0 };

  private lastPosition: FloorVector | undefined;
  private stridePhase = 0; // radians; one full turn = one stride (a left and a right step)
  private bobAmount = 0; // 0..1, eases in when you start walking and out when you stop

  update(player: Player, seconds: number, headBob: boolean): void {
    this.updateHeadBob(player, seconds, headBob);
    const { position: p, yaw, pitch } = player;
    let eye: Vector3Like = { x: p.x, y: WorldUnits.eyeHeight, z: p.z };

    if (this.overhead) {
      // Hover above and behind the player, looking down at them.
      const behind = { x: -Math.sin(yaw), z: Math.cos(yaw) };
      this.eye = { x: eye.x + behind.x * 3, y: eye.y + 7, z: eye.z + behind.z * 3 };
      this.target = eye;
    } else {
      eye = { x: eye.x + this.bobOffset.x, y: eye.y + this.bobOffset.y, z: eye.z + this.bobOffset.z };
      const look = lookDirection(yaw, pitch);
      this.eye = eye;
      this.target = { x: eye.x + look.x, y: eye.y + look.y, z: eye.z + look.z };
    }
  }

  /**
   * The bob follows distance walked, not time, so it matches your steps at any speed and stops when you stop
   * (including when you walk into a wall).
   * ```
   *   up/down:      sin(2 * phase)   two dips per stride, one per footfall
   *   side to side: sin(phase)       one sway per stride, toward the foot you're standing on
   * ```
   */
  private updateHeadBob(player: Player, seconds: number, enabled: boolean): void {
    // How far did the player actually move since last frame? (A big jump is a teleport: ignore it.)
    const p = player.position, last = this.lastPosition;
    let moved = last ? Math.hypot(p.x - last.x, p.z - last.z) : 0;
    if (moved > 0.5) moved = 0;
    this.lastPosition = p;

    this.stridePhase = (this.stridePhase + (moved / Tuning.strideLength) * 2 * Math.PI) % (2 * Math.PI);

    // Ease toward 1 while moving and back to 0 when still, over about a quarter of a second.
    const speed = seconds > 0 ? moved / seconds : 0;
    const target = enabled && speed > 0.3 ? 1 : 0;
    this.bobAmount += (target - this.bobAmount) * Math.min(1, seconds * 8);

    const r = player.right;
    const up = Math.sin(2 * this.stridePhase) * Tuning.headBobHeight;
    const sway = Math.sin(this.stridePhase) * Tuning.headBobSway;
    this.bobOffset = { x: r.x * sway * this.bobAmount, y: up * this.bobAmount, z: r.z * sway * this.bobAmount };
  }
}

import { describe, expect, it } from "vitest";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { FirstPersonCamera } from "../../../src/core/world/FirstPersonCamera";
import { Player } from "../../../src/core/world/Player";
import { TorchLight } from "../../../src/core/world/TorchLight";
import { Tuning } from "../../../src/core/world/Tuning";

/** C#: `CameraAndTorchTests` / `PlayerChecks.CheckHeadBob` and `CheckTorch`. */
const Frame = 1 / 60;

function bob(enabled: boolean): { maxWalking: number; still: number } {
  const grid = new DungeonGenerator(42).generate();
  const player = Player.startInFirstRoom(grid, new DoorSet(grid));
  const camera = new FirstPersonCamera();
  let maxWalking = 0;
  for (let i = 0; i < 60; i++) { // walk for one second
    const f = player.forward;
    player.move({ x: f.x * Tuning.walkSpeed * Frame, z: f.z * Tuning.walkSpeed * Frame });
    camera.update(player, Frame, enabled);
    maxWalking = Math.max(maxWalking, Math.abs(camera.bobOffset.y));
  }
  for (let i = 0; i < 60; i++) camera.update(player, Frame, enabled); // stand still for one second
  const o = camera.bobOffset;
  return { maxWalking, still: Math.hypot(o.x, o.y, o.z) };
}

describe("head bob", () => {
  it("while walking stays within its height, and settles when still", () => {
    const { maxWalking, still } = bob(true);
    expect(maxWalking).toBeGreaterThan(Tuning.headBobHeight * 0.5);
    expect(maxWalking).toBeLessThan(Tuning.headBobHeight + 0.001);
    expect(still).toBeLessThan(0.001);
  });
  it("turned off (the comfort setting) doesn't move the camera", () => {
    expect(bob(false).maxWalking).toBeLessThan(0.0001);
  });
});

describe("overhead camera", () => {
  it("hovers above and behind the player, looking at them", () => {
    const grid = new DungeonGenerator(42).generate();
    const player = Player.startInFirstRoom(grid, new DoorSet(grid)); // faces east
    const camera = new FirstPersonCamera();
    camera.overhead = true;
    camera.update(player, Frame, true);
    expect(camera.eye.y - camera.target.y).toBeCloseTo(7, 5);
    expect(camera.eye.x - camera.target.x).toBeCloseTo(-3, 5); // behind = west of an east-facing player
  });
});

describe("torch", () => {
  it("flickers a little around full brightness over ten seconds", () => {
    const torch = new TorchLight();
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < 600; i++) {
      torch.update(Frame);
      low = Math.min(low, torch.brightness);
      high = Math.max(high, torch.brightness);
    }
    expect(high - low).toBeGreaterThan(0.03);
    expect(low).toBeGreaterThan(1 - 2.5 * Tuning.torchFlicker);
    expect(high).toBeLessThan(1 + 2.5 * Tuning.torchFlicker);
  });
});

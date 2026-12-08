import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { pointKey, type GridPoint } from "../dungeon/GridPoint";
import { clamp, forward, right, toRadians, wrapAngle, type FloorVector } from "../Facing";
import { box, boxAround, overlaps, type Box2 } from "./Box2";
import { DoorLayout } from "./DoorLayout";
import { Tuning } from "./Tuning";

/** What the action key did. C#: `enum ActionResult`. */
export type ActionResult = "Nothing" | "OpenedDoor" | "ClosedDoor" | "FoundSecretDoor" | "Blocked";

/**
 * The player's body: where they stand, which way they face, and how they bump into things. C#: `Player.cs`.
 * Game state; it knows nothing about keys, the mouse or drawing.
 */
export class Player {
  private readonly layouts = new Map<string, DoorLayout>();
  private pos: FloorVector;
  private yawValue: number;
  private pitchValue = 0;

  constructor(private readonly grid: DungeonGrid, private readonly doors: DoorSet, position: FloorVector, yaw: number) {
    for (const d of doors.doors) this.layouts.set(pointKey(d), DoorLayout.for(grid, d));
    this.pos = position;
    this.yawValue = yaw;
  }

  /** Position on the floor: world X and world Z (the grid's y). C#'s Vector2 called that Z ".Y". */
  get position(): FloorVector { return this.pos; }
  /** Turn left/right in radians. 0 faces north (-Z); positive turns toward east (+X). */
  get yaw(): number { return this.yawValue; }
  /** Look up (positive) or down (negative), in radians. */
  get pitch(): number { return this.pitchValue; }
  get forward(): FloorVector { return forward(this.yawValue); }
  get right(): FloorVector { return right(this.yawValue); }
  get cell(): GridPoint { return { x: Math.floor(this.pos.x), y: Math.floor(this.pos.z) }; }

  /** A start spot in room 1: next to the stairs, facing them. */
  static startInFirstRoom(grid: DungeonGrid, doors: DoorSet): Player {
    const stairs = grid.rooms[0]?.center ?? { x: 1, y: 1 };
    return new Player(grid, doors, { x: stairs.x - 0.5, z: stairs.y + 0.5 }, Math.PI / 2);
  }

  /**
   * Debug start (`?spawnat=X,Z,facing`; C#: `--spawnat X Z facing`): stand at world (X, Z), facing a compass bearing
   * in degrees. Returns the player, or the reason it can't stand there.
   */
  static trySpawnAt(grid: DungeonGrid, doors: DoorSet, x: number, z: number, facingDegrees: number): Player | string {
    const player = new Player(grid, doors, { x, z }, toRadians(facingDegrees));
    if (x < 0 || z < 0 || x >= grid.width || z >= grid.height) return `(${x}, ${z}) is off the map (0..${grid.width}, 0..${grid.height})`;
    if (player.isBlocked()) return `(${x}, ${z}) is inside rock or a door`;
    return player;
  }

  /** True if the player's body overlaps anything solid where they stand. */
  isBlocked(): boolean {
    const body = Player.body(this.pos);
    return this.blockersNear(this.pos).some((b) => overlaps(body, b));
  }

  look(yawDelta: number, pitchDelta: number): void {
    this.yawValue = wrapAngle(this.yawValue + yawDelta);
    this.pitchValue = clamp(this.pitchValue + pitchDelta, -Tuning.maxPitch, Tuning.maxPitch);
  }

  /**
   * Moves by `delta` (world units), sliding along walls. Axis-separated collision: move along X only and push
   * out of anything we now overlap, then the same for Z. Each push is along one axis, so walking diagonally into
   * a wall keeps the sideways part of the motion: you slide along it instead of sticking.
   */
  move(delta: FloorVector): void {
    const Skin = 0.0001; // stop a hair short, so we don't count as touching next frame
    const r = Tuning.playerRadius;
    let x = this.pos.x, z = this.pos.z;

    // (A box we were already inside before this step, e.g. a door that just swung open onto us, is ignored
    //  so we can walk out of it instead of being shoved through something.)
    let before = Player.body({ x, z });
    x += delta.x;
    for (const b of this.blockersNear({ x, z }))
      if (overlaps(Player.body({ x, z }), b) && !overlaps(before, b)) x = delta.x > 0 ? b.minX - r - Skin : b.maxX + r + Skin;

    before = Player.body({ x, z });
    z += delta.z;
    for (const b of this.blockersNear({ x, z }))
      if (overlaps(Player.body({ x, z }), b) && !overlaps(before, b)) z = delta.z > 0 ? b.minZ - r - Skin : b.maxZ + r + Skin;

    this.pos = { x, z };
  }

  /**
   * The action key: picks the nearest door in front of the player within reach and toggles it. Secret doors are
   * found the same way: try to open the "wall" you suspect.
   */
  act(): ActionResult {
    let best: DoorLayout | undefined;
    let bestDistance = Number.MAX_VALUE;
    for (const layout of this.layouts.values()) {
      const toX = layout.cell.x + 0.5 - this.pos.x, toZ = layout.cell.y + 0.5 - this.pos.z;
      const distance = Math.hypot(toX, toZ);
      if (distance > Tuning.reachDistance || distance >= bestDistance) continue;
      // Must be roughly in front (within about 60 degrees), unless we're standing in the doorway.
      const ahead = this.forward;
      if (distance > 0.35 && (toX / distance) * ahead.x + (toZ / distance) * ahead.z < 0.5) continue;
      best = layout;
      bestDistance = distance;
    }
    if (!best) return "Nothing";

    const open = this.doors.isOpen(best.cell);
    if (open && overlaps(Player.body(this.pos), best.closedSpace)) return "Blocked"; // standing in the doorway

    this.doors.setOpen(best.cell, !open);
    return open ? "ClosedDoor" : best.secret ? "FoundSecretDoor" : "OpenedDoor";
  }

  private static body(p: FloorVector): Box2 {
    return boxAround(p.x, p.z, Tuning.playerRadius);
  }

  /** Everything solid near a point: rock cells around it, plus door parts. */
  private blockersNear(p: FloorVector): Box2[] {
    const cx = Math.floor(p.x), cz = Math.floor(p.z);
    const boxes: Box2[] = [];
    for (let z = cz - 1; z <= cz + 1; z++)
      for (let x = cx - 1; x <= cx + 1; x++) if (!this.grid.isOpen(x, z)) boxes.push(box(x, z, x + 1, z + 1));

    // Doors (an open door panel can reach into the next cell, so look two cells around).
    for (let z = cz - 2; z <= cz + 2; z++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        const layout = this.layouts.get(pointKey({ x, y: z }));
        if (layout) boxes.push(...layout.blockers(this.doors.isOpen(layout.cell)));
      }
    }
    return boxes;
  }
}

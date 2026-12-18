import type { ChestSet } from "../dungeon/ChestSet";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { cellKey, type GridPoint } from "../dungeon/GridPoint";
import { footprint } from "../dungeon/PropLayout";
import { clamp, forward, right, toRadians, wrapAngle, type FloorVector } from "../Facing";
import { box, boxAround, overlaps, type Box2 } from "./Box2";
import { DoorLayout } from "./DoorLayout";
import type { PlayerInput } from "./PlayerInput";
import { Tuning } from "./Tuning";

/** What the action key did. C#: `enum ActionResult`. */
export type ActionResult = "Nothing" | "OpenedDoor" | "ClosedDoor" | "FoundSecretDoor" | "Blocked" | "OpenedChest" | "ClosedChest";

// The C# player does its sums in 32-bit floats. Rounding after every step (Math.fround) gives the same numbers to the
// last bit, so a replay recorded in either game ends in the same place in the other (step W9).
const f = Math.fround;
const Radius = f(Tuning.playerRadius);
const Reach = f(Tuning.reachDistance);
const Skin = f(0.0001); // stop a hair short of a wall, so we don't count as touching next frame
const MaxPitch = f(Tuning.maxPitch);
const KeyTurnSpeed = f(Tuning.keyTurnSpeed), WalkSpeed = f(Tuning.walkSpeed), RunSpeed = f(Tuning.runSpeed);

/**
 * The player's body: where they stand, which way they face, and how they bump into things. C#: `Player.cs`.
 * Game state; it knows nothing about keys, the mouse or drawing.
 */
export class Player {
  private readonly layouts = new Map<number, DoorLayout>();
  private pos: FloorVector;
  private yawValue: number;
  private pitchValue = 0;
  private readonly rocks = new Map<number, Box2>();
  private readonly furniture = new Map<number, Box2>(); // each prop's box, worked out once: furniture doesn't move
  private readonly blockers: Box2[] = []; // reused by blockersNear every call

  /** `chests`: the ones the action key can open; leave it out for a world without any. */
  constructor(private readonly grid: DungeonGrid, private readonly doors: DoorSet, position: FloorVector, yaw: number,
    private readonly chests?: ChestSet) {
    for (const d of doors.doors) this.layouts.set(cellKey(d.x, d.y), DoorLayout.for(grid, d));
    for (const p of grid.props) this.furniture.set(cellKey(p.cell.x, p.cell.y), footprint(p));
    this.pos = { x: f(position.x), z: f(position.z) };
    this.yawValue = f(yaw);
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
  static startInFirstRoom(grid: DungeonGrid, doors: DoorSet, chests?: ChestSet): Player {
    const stairs = grid.rooms[0]?.center ?? { x: 1, y: 1 };
    return new Player(grid, doors, { x: stairs.x - 0.5, z: stairs.y + 0.5 }, Math.PI / 2, chests);
  }

  /**
   * Debug start (`?spawnat=X,Z,facing`; C#: `--spawnat X Z facing`): stand at world (X, Z), facing a compass bearing
   * in degrees. Returns the player, or the reason it can't stand there.
   */
  static trySpawnAt(grid: DungeonGrid, doors: DoorSet, x: number, z: number, facingDegrees: number,
    chests?: ChestSet): Player | string {
    const player = new Player(grid, doors, { x, z }, toRadians(facingDegrees), chests);
    if (x < 0 || z < 0 || x >= grid.width || z >= grid.height) return `(${x}, ${z}) is off the map (0..${grid.width}, 0..${grid.height})`;
    if (player.isBlocked()) return `(${x}, ${z}) is inside rock or a door`;
    return player;
  }

  /** True if the player's body overlaps anything solid where they stand. */
  isBlocked(): boolean {
    const body = Player.body(this.pos);
    for (const b of this.blockersNear(this.pos)) if (overlaps(body, b)) return true;
    return false;
  }

  /**
   * One frame of play: turn, walk (sliding along walls), and press the action key if asked. `seconds` is how long
   * this frame lasts. A replay always uses the same value (`StepSeconds`), which is what makes it come out the same
   * every time.
   */
  apply(input: PlayerInput, seconds: number): ActionResult {
    const s = f(seconds);
    this.look(f(f(input.lookYaw) + f(f(input.turn * KeyTurnSpeed) * s)), input.lookPitch);

    // Walk relative to where we now face. Normalize, so walking diagonally isn't faster than straight.
    const ahead = this.forward, side = this.right;
    const x = f(f(ahead.x * input.forward) + f(side.x * input.strafe));
    const z = f(f(ahead.z * input.forward) + f(side.z * input.strafe));
    if (x !== 0 || z !== 0) {
      const perLength = f(1 / length(x, z)); // MonoGame's Vector2.Normalize multiplies by 1 / length
      const speed = input.run ? RunSpeed : WalkSpeed;
      this.move({ x: f(f(f(x * perLength) * speed) * s), z: f(f(f(z * perLength) * speed) * s) });
    }

    return input.act ? this.act() : "Nothing";
  }

  look(yawDelta: number, pitchDelta: number): void {
    this.yawValue = wrapAngle(f(this.yawValue + f(yawDelta)));
    this.pitchValue = clamp(f(this.pitchValue + f(pitchDelta)), -MaxPitch, MaxPitch);
  }

  /**
   * Moves by `delta` (world units), sliding along walls. Axis-separated collision: move along X only and push
   * out of anything we now overlap, then the same for Z. Each push is along one axis, so walking diagonally into
   * a wall keeps the sideways part of the motion: you slide along it instead of sticking.
   */
  move(delta: FloorVector): void {
    let x = this.pos.x, z = this.pos.z;

    // (A box we were already inside before this step, e.g. a door that just swung open onto us, is ignored
    //  so we can walk out of it instead of being shoved through something.)
    let before = boxAround(x, z, Radius);
    x = f(x + f(delta.x));
    let body = boxAround(x, z, Radius);
    for (const b of this.blockersNear({ x, z })) {
      if (!overlaps(body, b) || overlaps(before, b)) continue;
      x = delta.x > 0 ? f(f(b.minX - Radius) - Skin) : f(f(b.maxX + Radius) + Skin);
      body = boxAround(x, z, Radius);
    }

    before = body;
    z = f(z + f(delta.z));
    body = boxAround(x, z, Radius);
    for (const b of this.blockersNear({ x, z })) {
      if (!overlaps(body, b) || overlaps(before, b)) continue;
      z = delta.z > 0 ? f(f(b.minZ - Radius) - Skin) : f(f(b.maxZ + Radius) + Skin);
      body = boxAround(x, z, Radius);
    }

    this.pos = { x, z };
  }

  /**
   * The action key: "use the thing in front of me". Picks the nearest door or chest in front of the player within
   * reach and toggles it. Secret doors are found the same way: try to open the "wall" you suspect.
   */
  act(): ActionResult {
    let best: DoorLayout | undefined;
    let bestDistance = Number.MAX_VALUE;
    for (const layout of this.layouts.values()) {
      const centre = centreOf(layout.cell);
      const distance = this.distanceTo(centre);
      if (distance > Reach || distance >= bestDistance) continue;
      // Must be roughly in front, unless we're standing in the doorway.
      if (distance > f(0.35) && !this.isInFront(centre)) continue;
      best = layout;
      bestDistance = distance;
    }

    // A chest wins only if it's nearer than the best door. Measured to where it stands, against its wall, not to the
    // middle of its cell: the player can stand there, and then the chest would be "behind" them.
    const chest = this.nearestChest(bestDistance);
    if (chest && this.chests) {
      const wasOpen = this.chests.isOpen(chest);
      this.chests.setOpen(chest, !wasOpen);
      return wasOpen ? "ClosedChest" : "OpenedChest";
    }
    if (!best) return "Nothing";

    const open = this.doors.isOpen(best.cell);
    if (open && overlaps(Player.body(this.pos), best.closedSpace)) return "Blocked"; // standing in the doorway

    this.doors.setOpen(best.cell, !open);
    return open ? "ClosedDoor" : best.secret ? "FoundSecretDoor" : "OpenedDoor";
  }

  /** The nearest chest in reach and in front that is nearer than `nearest`. */
  private nearestChest(nearest: number): GridPoint | undefined {
    let found: GridPoint | undefined;
    for (const { cell, spot } of this.chests?.chests ?? []) {
      const distance = this.distanceTo(spot);
      if (distance > Reach || distance >= nearest || !this.isInFront(spot)) continue;
      found = cell;
      nearest = distance;
    }
    return found;
  }

  private distanceTo(spot: FloorVector): number {
    return length(f(spot.x - this.pos.x), f(spot.z - this.pos.z));
  }

  /** True if the spot is within about 60 degrees of straight ahead. */
  private isInFront(spot: FloorVector): boolean {
    const toX = f(spot.x - this.pos.x), toZ = f(spot.z - this.pos.z);
    const perLength = f(1 / length(toX, toZ));
    const ahead = this.forward;
    return f(f(f(toX * perLength) * ahead.x) + f(f(toZ * perLength) * ahead.z)) >= 0.5;
  }

  private static body(p: FloorVector): Box2 {
    return boxAround(p.x, p.z, Radius);
  }

  /** A rock cell's box, made the first time it's needed and kept: rock doesn't move, and C#'s Box2 struct was free. */
  private rock(x: number, z: number): Box2 {
    const key = cellKey(x, z);
    let found = this.rocks.get(key);
    if (!found) this.rocks.set(key, found = box(x, z, x + 1, z + 1));
    return found;
  }

  /**
   * Everything solid near a point: rock cells around it, furniture, plus door parts. It fills one list that the player keeps and
   * reuses, instead of a new one each call: this runs twice a frame while walking. The list is only valid until the
   * next call. (C#: the same, since T5.)
   */
  private blockersNear(p: FloorVector): Box2[] {
    const cx = Math.floor(p.x), cz = Math.floor(p.z);
    const boxes = this.blockers;
    boxes.length = 0;
    for (let z = cz - 1; z <= cz + 1; z++)
      for (let x = cx - 1; x <= cx + 1; x++) {
        // Furniture: a box around its items, not the whole cell.
        const solid = this.grid.isOpen(x, z) ? this.furniture.get(cellKey(x, z)) : this.rock(x, z);
        if (solid) boxes.push(solid);
      }

    // Doors (an open door panel can reach into the next cell, so look two cells around).
    for (let z = cz - 2; z <= cz + 2; z++) {
      for (let x = cx - 2; x <= cx + 2; x++) {
        const layout = this.layouts.get(cellKey(x, z));
        layout?.addBlockers(this.doors.isOpen(layout.cell), boxes);
      }
    }
    return boxes;
  }
}

/** The middle of a cell's floor. */
function centreOf(cell: GridPoint): FloorVector {
  return { x: f(cell.x + 0.5), z: f(cell.y + 0.5) };
}

/** `Vector2.Length()`: each step rounded to a float. */
function length(x: number, z: number): number {
  return f(Math.sqrt(f(f(x * x) + f(z * z))));
}

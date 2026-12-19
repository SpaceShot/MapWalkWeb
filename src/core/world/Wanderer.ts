import { DotNetRandom } from "../DotNetRandom";
import { CellType } from "../dungeon/CellType";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import type { GridPoint } from "../dungeon/GridPoint";
import { clamp, wrapAngle, type FloorVector } from "../Facing";
import { GridPath } from "./GridPath";
import { Tuning } from "./Tuning";

// Like the player (step W9), a wanderer does its sums in 32-bit floats, so it's in the same place at the same moment in
// both games.
const f = Math.fround;
const TwoPi = f(Math.PI * 2);
const Speed = f(0.75); // cells per second (matched to the walk clip, so feet don't slide)
const TurnSpeed = 6; // radians per second
const MinIdleSeconds = f(1.5), MaxIdleSeconds = 5;

/**
 * A dungeon dweller that wanders from room to room (no AI beyond that, no combat). C#: `Wanderer.cs`.
 * ```
 *   standing ──time's up──► pick a random spot in a random room, find a path
 *      ▲                                      │
 *      │                                      ▼
 *   arrived ◄── walk from cell centre to cell centre ◄──► a closed door: open it, wait for it to swing
 * ```
 * It opens ordinary doors on the way and leaves them open. To it a secret door is wall, even one the player has
 * opened, so it never gives one away. It walks around traps, pits and furniture, but not around the player or others.
 * Game state only: the game pairs each wanderer with an animated model to draw it.
 */
export class Wanderer {
  private readonly random: DotNetRandom;
  private readonly search: GridPath;
  private readonly path: Int32Array; // the trip, as slots: path[next] up to path[end] are still to walk
  private readonly mayEnter = (x: number, y: number): boolean => this.canEnter(x, y); // made once, not once per trip
  private next = 0;
  private end = 0;
  private nextCell: GridPoint; // path[next] as a cell
  private wait: number;
  private positionValue: FloorVector;
  private yawValue: number;
  private walkingValue = false;

  constructor(private readonly grid: DungeonGrid, private readonly doors: DoorSet, start: GridPoint, seed: number) {
    this.random = new DotNetRandom(seed);
    this.search = new GridPath(grid);
    this.path = new Int32Array(this.search.maxSteps);
    this.nextCell = start;
    this.positionValue = { x: f(start.x + 0.5), z: f(start.y + 0.5) };
    this.yawValue = f(this.random.nextSingle() * TwoPi);
    this.wait = f(this.random.nextSingle() * MaxIdleSeconds);
  }

  /** Where it stands on the floor, like `Player.position`. */
  get position(): FloorVector { return this.positionValue; }
  /** Facing, as for the player: 0 = north (-Z), positive turns toward east (+X). */
  get yaw(): number { return this.yawValue; }
  /** True while walking (the game plays "walk"), false while standing (the game plays "idle"). */
  get walking(): boolean { return this.walkingValue; }
  /** How many more seconds it will stand still, as far as it has decided. 0 while walking. */
  get standsFor(): number { return this.walkingValue ? 0 : Math.max(0, this.wait); }
  get cell(): GridPoint { return { x: Math.floor(this.positionValue.x), y: Math.floor(this.positionValue.z) }; }

  /** Wanderers walk on floor, stairs and doors, never into rock, a secret door, a trap, a pit or furniture. */
  canEnter(x: number, y: number): boolean {
    const type = this.grid.get(x, y);
    return (type === CellType.Floor || type === CellType.Door || type === CellType.StairsDown || type === CellType.StairsUp) &&
      !this.grid.hasProp(x, y);
  }

  update(elapsed: number): void {
    const seconds = f(elapsed);
    if (this.wait > 0) {
      this.wait = f(this.wait - seconds);
      this.walkingValue = false;
      return;
    }
    if (this.next === this.end && !this.planTrip()) {
      this.wait = MinIdleSeconds;
      return;
    }

    const door = this.nextCell;
    if (this.doors.isDoor(door) && !this.doors.isOpen(door)) {
      this.doors.setOpen(door, true); // open it, then wait for it to swing out of the way
      this.wait = f(Tuning.doorOpenSeconds);
      this.walkingValue = false;
      return;
    }
    this.walkingValue = true;
    this.walk(seconds);
  }

  /** One frame toward the centre of the next cell. */
  private walk(seconds: number): void {
    const { x, z } = this.positionValue;
    const target = { x: f(this.nextCell.x + 0.5), z: f(this.nextCell.y + 0.5) };
    const toX = f(target.x - x), toZ = f(target.z - z);
    const distance = f(Math.sqrt(f(f(toX * toX) + f(toZ * toZ))));
    this.turnToward(f(Math.atan2(toX, -toZ)), seconds);
    const step = f(Speed * seconds);
    if (step < distance) {
      const perCell = f(1 / distance); // MonoGame divides a vector by multiplying with 1 / divider
      this.positionValue = { x: f(x + f(f(toX * perCell) * step)), z: f(z + f(f(toZ * perCell) * step)) };
      return;
    }
    this.positionValue = target;
    this.next++;
    if (this.next < this.end) this.nextCell = this.search.cellAt(this.path[this.next] ?? 0);
    else this.wait = f(MinIdleSeconds + f(f(MaxIdleSeconds - MinIdleSeconds) * this.random.nextSingle())); // arrived: stand around for a while
  }

  /** Picks a random floor cell in a random room and plans a path there. False if there's nowhere to go. */
  private planTrip(): boolean {
    const { rooms } = this.grid, { cell } = this;
    for (let attempt = 0; attempt < 10; attempt++) {
      const room = rooms[this.random.nextMax(rooms.length)];
      if (!room) continue;
      const goal = { x: room.x + this.random.nextMax(room.width), y: room.y + this.random.nextMax(room.height) };
      if (!this.canEnter(goal.x, goal.y)) continue;
      const steps = this.search.find(cell, goal, this.mayEnter, this.path);
      if (steps <= 0) continue; // can't be reached, or already there
      this.next = 0;
      this.end = steps;
      this.nextCell = this.search.cellAt(this.path[0] ?? 0);
      return true;
    }
    return false;
  }

  /** Turns at most TurnSpeed * seconds, the short way round. */
  private turnToward(yaw: number, seconds: number): void {
    const maxTurn = f(TurnSpeed * seconds);
    const turn = clamp(wrapAngle(f(yaw - this.yawValue)), -maxTurn, maxTurn);
    this.yawValue = wrapAngle(f(this.yawValue + turn));
  }
}

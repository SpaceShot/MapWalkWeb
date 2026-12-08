import { DotNetRandom } from "../DotNetRandom";
import { CellType } from "../dungeon/CellType";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { samePoint, type GridPoint } from "../dungeon/GridPoint";
import type { FloorVector } from "../Facing";
import { findPath } from "./GridPath";
import { Tuning } from "./Tuning";

// The C# Wanderer does its sums in float. Math.fround after each step gives the same numbers, so a wanderer walks the
// same route at the same moments in both games (tests/core/world/Wanderer.test.ts checks this against the C# code).
const f = Math.fround;
const Pi = f(Math.PI), TwoPi = f(Math.PI * 2); // MonoGame's MathHelper.Pi and TwoPi are floats

/**
 * A dungeon dweller that wanders from room to room (prototype: no AI beyond that, no combat). C#: `Wanderer.cs`
 * (branch proto/models). It picks a random spot in a random room, finds a path, walks it cell centre to cell centre,
 * opens ordinary doors on the way, then stands around for a bit. It knows about secret doors no more than the player
 * does, and it steps around traps and pits. It doesn't bump into the player or other wanderers.
 * Game state only: the game pairs each Wanderer with an Animator and a model to draw it.
 *
 *     standing (wait > 0) --time's up--> plan a trip (random room, breadth-first path)
 *          ^                                  |
 *          |                                  v
 *       arrived <---- walk to the next cell centre <---- door closed? open it, wait for it to swing
 */
export class Wanderer {
  static readonly speed = f(0.75); // cells per second (matched to the walk clip so feet don't slide)
  static readonly turnSpeed = 6; // radians per second
  private static readonly minIdleSeconds = f(1.5);
  private static readonly maxIdleSeconds = 5;

  private readonly random: DotNetRandom;
  private readonly path: GridPoint[] = []; // a queue: the next cell is path[0]
  private wait: number;
  private positionValue: FloorVector;
  private yawValue: number;
  private walkingValue = false;

  constructor(private readonly grid: DungeonGrid, private readonly doors: DoorSet, start: GridPoint, seed: number) {
    this.random = new DotNetRandom(seed);
    this.positionValue = { x: f(start.x + 0.5), z: f(start.y + 0.5) };
    this.yawValue = f(this.random.nextSingle() * TwoPi);
    this.wait = f(this.random.nextSingle() * Wanderer.maxIdleSeconds);
  }

  /** Where it stands on the floor (world X and Z), like `Player.position`. */
  get position(): FloorVector { return this.positionValue; }

  /** Facing, same convention as the player: 0 = north (-Z), positive turns toward east (+X). */
  get yaw(): number { return this.yawValue; }

  /** True while walking (the game plays "walk"), false while standing (the game plays "idle"). */
  get walking(): boolean { return this.walkingValue; }

  get cell(): GridPoint {
    return { x: Math.floor(this.positionValue.x), y: Math.floor(this.positionValue.z) };
  }

  /** Wanderers walk on floor, stairs and doors, never into rock, a secret door, a trap or a pit. */
  canEnter(cell: GridPoint): boolean {
    const type = this.grid.at(cell);
    return type === CellType.Floor || type === CellType.Door || type === CellType.StairsDown || type === CellType.StairsUp;
  }

  update(seconds: number): void {
    seconds = f(seconds);
    if (this.wait > 0) {
      this.wait = f(this.wait - seconds);
      this.walkingValue = false;
      return;
    }
    if (this.path.length === 0 && !this.planTrip()) {
      this.wait = Wanderer.minIdleSeconds;
      return;
    }

    const next = this.path[0] as GridPoint;
    if (this.doors.isDoor(next) && !this.doors.isOpen(next)) {
      this.doors.setOpen(next, true); // open it, then wait for it to swing out of the way
      this.wait = f(Tuning.doorOpenSeconds);
      this.walkingValue = false;
      return;
    }

    this.walkingValue = true;
    const p = this.positionValue;
    const toX = f(f(next.x + 0.5) - p.x), toZ = f(f(next.y + 0.5) - p.z);
    const distance = f(Math.sqrt(f(f(toX * toX) + f(toZ * toZ))));
    this.turnToward(f(Math.atan2(toX, -toZ)), seconds);
    const step = f(Wanderer.speed * seconds);
    if (step >= distance) {
      this.positionValue = { x: f(next.x + 0.5), z: f(next.y + 0.5) };
      this.path.shift();
      if (this.path.length === 0) // arrived: stand around for a while (C#: MathHelper.Lerp(min, max, amount))
        this.wait = f(Wanderer.minIdleSeconds + f(f(Wanderer.maxIdleSeconds - Wanderer.minIdleSeconds) * this.random.nextSingle()));
    } else {
      const factor = f(1 / distance); // MonoGame's Vector2 / float multiplies by 1 / divider
      this.positionValue = { x: f(p.x + f(f(toX * factor) * step)), z: f(p.z + f(f(toZ * factor) * step)) };
    }
  }

  /** Picks a random floor cell in a random room and plans a path there. False if there's nowhere to go. */
  private planTrip(): boolean {
    for (let attempt = 0; attempt < 10; attempt++) {
      const room = this.grid.rooms[this.random.nextMax(this.grid.rooms.length)];
      if (!room) continue;
      const goal = { x: room.x + this.random.nextMax(room.width), y: room.y + this.random.nextMax(room.height) };
      if (samePoint(goal, this.cell) || !this.canEnter(goal)) continue;
      const path = findPath(this.grid, this.cell, goal, (c) => this.canEnter(c));
      if (path) {
        this.path.push(...path);
        return true;
      }
    }
    return false;
  }

  /** Turns at most turnSpeed * seconds, the short way round. */
  private turnToward(yaw: number, seconds: number): void {
    const difference = wrapAngle(f(yaw - this.yawValue));
    const maxTurn = f(Wanderer.turnSpeed * seconds);
    this.yawValue = wrapAngle(f(this.yawValue + Math.min(Math.max(difference, -maxTurn), maxTurn)));
  }
}

/** MonoGame's `MathHelper.WrapAngle`: an angle in (-pi, pi]. */
export function wrapAngle(angle: number): number {
  if (angle > -Pi && angle <= Pi) return angle;
  angle = f(angle % TwoPi);
  if (angle <= -Pi) return f(angle + TwoPi);
  if (angle > Pi) return f(angle - TwoPi);
  return angle;
}

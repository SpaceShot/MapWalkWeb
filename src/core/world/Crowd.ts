import { DotNetRandom } from "../DotNetRandom";
import { CellType } from "../dungeon/CellType";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import type { GridPoint } from "../dungeon/GridPoint";
import type { Player } from "./Player";
import { Wanderer } from "./Wanderer";

/** One member of the crowd: its game state, and which model it wears (the C# `i % models.Count`). */
export interface CrowdMember {
  readonly body: Wanderer;
  readonly modelIndex: number;
}

/**
 * A new crowd of wanderers: one in the first room (so there's someone to see at the start), the rest in other
 * rooms. Seeded from the dungeon, so the same seed starts the same way. C#: `Characters.Populate` (proto/models),
 * moved into core here because it is game state, and so it can be tested.
 */
export function populateCrowd(grid: DungeonGrid, doors: DoorSet, count: number, nearPlayer: GridPoint, modelCount: number): CrowdMember[] {
  const crowd: CrowdMember[] = [];
  const random = new DotNetRandom(grid.seed);
  for (let i = 0; i < count; i++) {
    // Same order of random draws as C#: the room, then the cell in it, then the wanderer's own seed.
    const start = i === 0 ? nearPlayer : randomFloor(grid, random, 1 + random.nextMax(Math.max(1, grid.rooms.length - 1)));
    const body = new Wanderer(grid, doors, start, random.next());
    if (!body.canEnter(start)) continue;
    crowd.push({ body, modelIndex: i % Math.max(1, modelCount) });
  }
  return crowd;
}

function randomFloor(grid: DungeonGrid, random: DotNetRandom, room: number): GridPoint {
  const r = grid.rooms[Math.min(room, grid.rooms.length - 1)];
  if (!r) return { x: 0, y: 0 };
  return { x: r.x + random.nextMax(r.width), y: r.y + random.nextMax(r.height) };
}

/**
 * A floor cell a few steps ahead of the player in their room, for the first wanderer (so one is in view at the start).
 * C#: `Game1.InFrontOfPlayer` (proto/models).
 */
export function cellInFrontOf(grid: DungeonGrid, player: Player): GridPoint {
  const room = grid.rooms[0];
  if (!room) return player.cell;
  const forward = player.forward, right = player.right, p = player.position;
  // Two steps ahead and one to the side first: straight ahead is the stairs, which would hide it.
  const tries: [number, number][] = [[2.5, 1], [2.5, -1], [3, 0], [2, 0], [1, 0]];
  for (const [ahead, side] of tries) {
    const cell = {
      x: Math.floor(Math.fround(p.x + forward.x * ahead + right.x * side)),
      y: Math.floor(Math.fround(p.z + forward.z * ahead + right.z * side)),
    };
    if (room.contains(cell.x, cell.y) && grid.at(cell) === CellType.Floor) return cell;
  }
  return room.center;
}

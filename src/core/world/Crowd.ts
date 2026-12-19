import { DotNetRandom } from "../DotNetRandom";
import { CellType } from "../dungeon/CellType";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import type { GridPoint } from "../dungeon/GridPoint";
import type { Player } from "./Player";
import { Wanderer } from "./Wanderer";

/*
 * Decides where the wandering characters start. C#: `Crowd.cs`. The same dungeon, the same player start and the same count
 * always give the same crowd, so a replay file only has to say how many there are.
 */

/**
 * The first character (the knight) stands in the first room, so there's someone to see at the start. The others (goblins and
 * zombies) start in other rooms. C#: `Crowd.Create`.
 */
export function createCrowd(grid: DungeonGrid, doors: DoorSet, player: Player, count: number): Wanderer[] {
  const random = new DotNetRandom(grid.seed);
  return Array.from({ length: count }, (_, i) => {
    const start = i === 0 ? inFrontOf(player, grid) : randomFloor(grid, random); // before the wanderer's own seed is drawn
    return new Wanderer(grid, doors, start, random.next());
  });
}

/** A free floor cell in any room but the first: no trap, pit, stairs or furniture. */
function randomFloor(grid: DungeonGrid, random: DotNetRandom): GridPoint {
  const { rooms } = grid;
  for (;;) { // ends: every room is mostly bare floor
    const room = rooms[rooms.length === 1 ? 0 : random.nextRange(1, rooms.length)];
    if (!room) throw new Error("a dungeon without rooms has no place for anyone");
    const x = room.x + random.nextMax(room.width), y = room.y + random.nextMax(room.height);
    if (isBareFloor(grid, x, y)) return { x, y };
  }
}

/** A floor cell a few steps ahead of the player in the first room, so the knight is in view at the start. */
function inFrontOf(player: Player, grid: DungeonGrid): GridPoint {
  const f = Math.fround;
  const [room] = grid.rooms;
  if (!room) return player.cell;
  // At the start the stairs are right ahead: far enough back, you see over them. The others are for small rooms and for
  // &spawnat, closer to a wall.
  const tries = [[4, 0], [2.5, 0], [2, 0], [1.5, 0.5], [1.5, -0.5]] as const;
  const { position, forward, right } = player;
  for (const [ahead, side] of tries) {
    const x = Math.floor(f(f(position.x + f(forward.x * ahead)) + f(right.x * side)));
    const y = Math.floor(f(f(position.z + f(forward.z * ahead)) + f(right.z * side)));
    if (room.contains(x, y) && isBareFloor(grid, x, y)) return { x, y };
  }
  return room.center;
}

function isBareFloor(grid: DungeonGrid, x: number, y: number): boolean {
  return grid.get(x, y) === CellType.Floor && !grid.hasProp(x, y);
}

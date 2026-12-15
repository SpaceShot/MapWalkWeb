import { CellType } from "./CellType";
import type { DungeonGrid } from "./DungeonGrid";
import type { GridPoint } from "./GridPoint";

/*
 * Where the props in the first room stand: a chest and a crate on either side of the stairs up, one cell further from
 * the player's start, so both are in view. (The centre cell holds the stairs, which would hide anything straight
 * behind them.) Fixed rules, not part of the generator yet. C#: `StartRoom.cs`.
 */

/** North of the stairs: on the left from where the player starts. C#: `StartRoom.ChestCell`. */
export function chestCell(grid: DungeonGrid): GridPoint | undefined {
  return freeCellNearStairs(grid, 1, -1);
}

/** South of the stairs: on the right from where the player starts. C#: `StartRoom.CrateCell`. */
export function crateCell(grid: DungeonGrid): GridPoint | undefined {
  return freeCellNearStairs(grid, 1, 1);
}

/** The cell that many steps from the room's centre, or undefined if it isn't plain floor inside the room. */
function freeCellNearStairs(grid: DungeonGrid, dx: number, dy: number): GridPoint | undefined {
  const room = grid.rooms[0];
  if (!room) return undefined;
  const cell = { x: room.center.x + dx, y: room.center.y + dy };
  return room.contains(cell.x, cell.y) && grid.at(cell) === CellType.Floor ? cell : undefined;
}

import type { DotNetRandom } from "../../DotNetRandom";
import { CellType } from "../CellType";
import type { DungeonGrid } from "../DungeonGrid";
import type { GridPoint } from "../GridPoint";
import { Facing, opposite, stepOf, type Prop } from "../Prop";
import { countCutOffByFurniture } from "../Reachability";
import type { Room } from "../Room";

/* What every stage that places furniture needs: which cells are free, and how to try a piece. C#: `Furnishing.cs`. */

/** A place against a wall, and the way furniture there faces (away from the wall). */
export interface WallSpot {
  readonly cell: GridPoint;
  readonly facing: Facing;
}

/** True if the cell touches something open outside its room: a door, or a corridor running past an open wall. */
export function nextToAWayIn(grid: DungeonGrid, room: Room, x: number, y: number): boolean {
  const open = (nx: number, ny: number): boolean => !room.contains(nx, ny) && grid.isOpen(nx, ny);
  return open(x + 1, y) || open(x - 1, y) || open(x, y + 1) || open(x, y - 1);
}

/** True if furniture may stand here: plain, empty floor, not in a way in, and not under the room's number on the map. */
export function isFree(grid: DungeonGrid, room: Room, x: number, y: number): boolean {
  return room.contains(x, y) && grid.get(x, y) === CellType.Floor && !grid.hasProp(x, y) &&
    !nextToAWayIn(grid, room, x, y) && !room.isLabelCell(x, y);
}

/** True if there's solid rock behind whatever stands in this cell, facing this way. */
export function rockBehind(grid: DungeonGrid, cell: GridPoint, facing: Facing): boolean {
  const behind = stepOf(opposite(facing));
  return grid.get(cell.x + behind.x, cell.y + behind.y) === CellType.Rock;
}

/** Adds the prop, then takes it away again if it cut anything off. */
export function tryPlace(grid: DungeonGrid, prop: Prop): boolean {
  if (grid.hasProp(prop.cell.x, prop.cell.y)) return false;
  grid.addProp(prop);
  if (countCutOffByFurniture(grid) === 0) return true;
  grid.removeLastProp();
  return false;
}

/**
 * Room cells with solid rock behind them, each with the way it faces (away from that rock). Never a cell in a way in,
 * nor the corner where the map writes the room's number.
 */
export function wallSpots(grid: DungeonGrid, room: Room): WallSpot[] {
  const spots: WallSpot[] = [];
  for (let y = room.y; y < room.bottom; y++)
    for (let x = room.x; x < room.right; x++) {
      if (grid.get(x, y) !== CellType.Floor || nextToAWayIn(grid, room, x, y) || room.isLabelCell(x, y)) continue;
      // The first rock side found, in a fixed order, is the wall the furniture stands against.
      const cell = { x, y };
      const facing = [Facing.South, Facing.West, Facing.North, Facing.East].find((side) => rockBehind(grid, cell, side));
      if (facing !== undefined) spots.push({ cell, facing });
    }
  return spots;
}

/** Fisher-Yates: every order equally likely. */
export function shuffle(list: unknown[], random: DotNetRandom): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = random.nextMax(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
}

import type { DungeonGrid } from "../DungeonGrid";
import type { GridPoint } from "../GridPoint";
import { Facing, isNorthSouth, opposite, PropKind, RoomTheme, stepOf, turned } from "../Prop";
import type { Room } from "../Room";
import { isFree, nextToAWayIn, rockBehind, tryPlace } from "./Furnishing";
import type { GenerationContext } from "./GenerationContext";

const MinHall = 5; // cells along and across the axis: smaller rooms don't feel like a shrine
const MaxPairs = 3;

/** A place for an altar: its cell, the way it faces, and how many steps the nearest way in is. */
interface AltarSpot {
  readonly cell: GridPoint;
  readonly facing: Facing;
  readonly stepsToWayIn: number;
}

/**
 * Turns the grandest room left into a shrine: an altar in the middle of one wall and statues in pairs, mirrored left
 * and right of it. Symmetry is what makes a room look important, so a room that can't be symmetrical is skipped.
 * C#: `ShrineStage.cs`.
 *
 *     #############
 *     # 2         #        A  altar, in the middle of its wall, as far from the ways in as it can be
 *     #s   s   s  #        s  statues: a pair beside the altar, then pairs along the walls, facing each other
 *     #A          D
 *     #s   s   s  #        the axis runs from the altar into the room; everything mirrors across it
 *     #           #
 *     #############
 *
 * It rolls no dice: the room's size and doors decide everything. It runs after the storerooms and takes a room they
 * didn't, so adding or removing shrines never moves a barrel.
 */
export function shrineStage(context: GenerationContext): void {
  const { grid } = context;
  let wanted = context.settings.shrines;
  // Biggest room first; of two the same size, the later one. Never the first room (the player starts there).
  const rooms = grid.rooms.slice(1).sort((a, b) => b.width * b.height - a.width * a.height || b.number - a.number);
  for (const room of rooms) {
    if (wanted === 0) return;
    if (grid.themeOf(room) !== RoomTheme.None || !tryFurnish(grid, room)) continue;
    grid.themes.set(room.number, RoomTheme.Shrine);
    wanted--;
  }
}

function tryFurnish(grid: DungeonGrid, room: Room): boolean {
  // Furthest from the ways in first. A tie keeps the order of the walls: C#'s OrderByDescending and JavaScript's sort
  // both promise that ("stable").
  for (const spot of altarSpots(grid, room).sort((a, b) => b.stepsToWayIn - a.stepsToWayIn)) {
    if (!tryPlace(grid, { kind: PropKind.Altar, variant: 0, cell: spot.cell, facing: spot.facing, count: 1 })) continue;
    if (placeStatues(grid, room, spot) > 0) return true;
    grid.removeLastProp(); // an altar with no statues isn't a shrine yet: try another wall
  }
  return false;
}

/** The middle of each wall that has a middle (an odd number of cells), in a hall long and wide enough. */
function altarSpots(grid: DungeonGrid, room: Room): AltarSpot[] {
  if (room.width < MinHall || room.height < MinHall) return [];
  const { x: midX, y: midY } = room.center;
  const walls: [cell: GridPoint, facing: Facing, wallLength: number][] = [
    [{ x: midX, y: room.y }, Facing.South, room.width],
    [{ x: midX, y: room.bottom - 1 }, Facing.North, room.width],
    [{ x: room.x, y: midY }, Facing.East, room.height],
    [{ x: room.right - 1, y: midY }, Facing.West, room.height],
  ];
  return walls
    .filter(([cell, facing, wallLength]) => wallLength % 2 === 1 && standsFree(grid, room, cell, facing))
    .map(([cell, facing]) => ({ cell, facing, stepsToWayIn: stepsToWayIn(grid, room, cell) }));
}

/** Places statue pairs: one beside the altar, then every second cell along the side walls. Returns how many stand. */
function placeStatues(grid: DungeonGrid, room: Room, altar: AltarSpot): number {
  const front = altar.facing;
  const side = turned(front, 1); // a quarter turn: along the altar's wall
  const [length, width] = isNorthSouth(front) ? [room.height, room.width] : [room.width, room.height];
  const toSideWall = Math.trunc(width / 2); // from the axis to the cells along a side wall

  const cellAt = (aside: number, depth: number): GridPoint => ({
    x: altar.cell.x + stepOf(side).x * aside + stepOf(front).x * depth,
    y: altar.cell.y + stepOf(side).y * aside + stepOf(front).y * depth,
  });

  // Both statues or neither: half a pair would spoil the symmetry.
  const tryPair = (aside: number, depth: number, facingOnSide: Facing, facingOnOtherSide: Facing): boolean => {
    const a = cellAt(aside, depth), b = cellAt(-aside, depth);
    if (!standsFree(grid, room, a, facingOnSide) || !standsFree(grid, room, b, facingOnOtherSide)) return false;
    if (!tryPlace(grid, { kind: PropKind.Statue, variant: 0, cell: a, facing: facingOnSide, count: 1 })) return false;
    if (tryPlace(grid, { kind: PropKind.Statue, variant: 0, cell: b, facing: facingOnOtherSide, count: 1 })) return true;
    grid.removeLastProp();
    return false;
  };

  // Beside the altar, with a gap of one cell if there's room for it.
  let pairs = tryPair(2, 0, front, front) || tryPair(1, 0, front, front) ? 1 : 0;
  // Along the side walls, facing each other across the hall. The last cell is left open: that's the far end.
  for (let depth = 2; depth < length - 1 && pairs < MaxPairs; depth += 2)
    if (tryPair(toSideWall, depth, opposite(side), side)) pairs++;
  return pairs;
}

/** A free cell with rock behind whatever stands there. */
function standsFree(grid: DungeonGrid, room: Room, cell: GridPoint, facing: Facing): boolean {
  return isFree(grid, room, cell.x, cell.y) && rockBehind(grid, cell, facing);
}

function stepsToWayIn(grid: DungeonGrid, room: Room, from: GridPoint): number {
  let nearest = Number.MAX_SAFE_INTEGER;
  for (let y = room.y; y < room.bottom; y++)
    for (let x = room.x; x < room.right; x++)
      if (nextToAWayIn(grid, room, x, y)) nearest = Math.min(nearest, Math.abs(x - from.x) + Math.abs(y - from.y));
  return nearest;
}

import type { DotNetRandom } from "../../DotNetRandom";
import { CellType } from "../CellType";
import type { DungeonGrid } from "../DungeonGrid";
import type { GridPoint } from "../GridPoint";
import { Facing, PropKind, RoomTheme } from "../Prop";
import { shapeOf } from "../PropLayout";
import type { Room } from "../Room";
import { nextToAWayIn, shuffle, tryPlace, wallSpots } from "./Furnishing";
import type { GenerationContext } from "./GenerationContext";

/**
 * Furnishes a few rooms so they tell a story: a storeroom has crates and barrels along its walls and maybe a table.
 * Most rooms stay bare on purpose. C#: `DressingStage.cs`.
 *
 * It runs after everything that shapes the dungeon and draws from its own random stream, so changing anything here
 * never moves a wall, door, stair or trap. It never changes a cell either: furniture lives in `grid.props`.
 *
 * The lasting rule it keeps: furniture never blocks the way (`tryPlace`).
 */
export function dressingStage(context: GenerationContext): void {
  const { grid } = context;
  const random = context.stream("dressing");

  const candidates = grid.rooms.slice(1); // any room but the first (the player starts there)
  for (let n = 0; n < context.settings.storerooms && candidates.length > 0; n++) {
    const [room] = candidates.splice(random.nextMax(candidates.length), 1);
    if (!room) continue;
    grid.themes.set(room.number, RoomTheme.Storeroom);
    furnishStoreroom(grid, room, random);
  }
}

function furnishStoreroom(grid: DungeonGrid, room: Room, random: DotNetRandom): void {
  // Along the walls: shuffle the spots, then fill about 40% of them with crates or barrels.
  const spots = wallSpots(grid, room);
  shuffle(spots, random);
  let wanted = Math.max(2, Math.trunc((spots.length * 2) / 5));
  for (const { cell, facing } of spots) {
    if (wanted === 0) break;
    const kind = random.nextMax(100) < 45 ? PropKind.Crate : PropKind.Barrel;
    const count = random.nextRange(1, shapeOf(kind).maxCount + 1);
    if (tryPlace(grid, { kind, variant: 0, cell, facing, count })) wanted--;
  }

  // Half the storerooms get a work table, somewhere away from the walls.
  if (random.nextMax(2) === 0) {
    const middle = middleSpots(grid, room);
    if (middle.length > 0) {
      const cell = middle[random.nextMax(middle.length)] as GridPoint;
      const facing = random.nextMax(2) === 0 ? Facing.South : Facing.East;
      tryPlace(grid, { kind: PropKind.Table, variant: 0, cell, facing, count: 1 });
    }
  }
}

/** Room cells with room floor on all four sides (not against a wall, not in a doorway). */
function middleSpots(grid: DungeonGrid, room: Room): GridPoint[] {
  const spots: GridPoint[] = [];
  for (let y = room.y + 1; y < room.bottom - 1; y++)
    for (let x = room.x + 1; x < room.right - 1; x++)
      if (grid.get(x, y) === CellType.Floor && !nextToAWayIn(grid, room, x, y)) spots.push({ x, y });
  return spots;
}

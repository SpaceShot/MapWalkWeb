import type { DotNetRandom } from "../../DotNetRandom";
import type { DungeonGrid } from "../DungeonGrid";
import { PropKind, RoomTheme, stepOf } from "../Prop";
import type { Room } from "../Room";
import { shuffle, tryPlace, wallSpots } from "./Furnishing";
import type { GenerationContext } from "./GenerationContext";

/**
 * Spreads chests, and a few crates someone left behind, around the dungeon. Always against a wall, never in the first
 * room, at most one chest per room. A chest may stand among a storeroom's barrels, but never in a shrine (it would
 * spoil the symmetry). Loose crates go only in rooms with nothing else in them. C#: `TreasureStage.cs`.
 *
 * Chests and crates each have their own random stream, and the stage runs after the themed rooms: tuning how many
 * crates lie about never moves a chest, and neither ever moves a barrel or a statue.
 */
export function treasureStage(context: GenerationContext): void {
  const { grid, settings } = context;
  scatter(grid, PropKind.Chest, settings.chests, context.stream("chests"), (room) => grid.themeOf(room) !== RoomTheme.Shrine);
  scatter(grid, PropKind.Crate, settings.looseCrates, context.stream("loose crates"),
    (room) => grid.themeOf(room) === RoomTheme.None && !grid.props.some((p) => room.contains(p.cell.x, p.cell.y)));
}

/** Puts one piece in each of up to `wanted` different rooms that suit it. */
function scatter(grid: DungeonGrid, kind: PropKind, wanted: number, random: DotNetRandom, suits: (room: Room) => boolean): void {
  const rooms = grid.rooms.slice(1).filter(suits);
  shuffle(rooms, random);
  for (const room of rooms) {
    if (wanted === 0) return;
    const spots = wallSpots(grid, room);
    shuffle(spots, random);
    for (const { cell, facing } of spots) {
      // Someone has to stand in front of a chest to open it, so the cell it faces must be free.
      const front = stepOf(facing);
      if (grid.hasProp(cell.x + front.x, cell.y + front.y)) continue;
      if (!tryPlace(grid, { kind, variant: 0, cell, facing, count: 1 })) continue;
      wanted--;
      break;
    }
  }
}

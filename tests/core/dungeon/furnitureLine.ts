import type { DungeonGrid } from "../../../src/core/dungeon/DungeonGrid";
import { Facing, PropKind, RoomTheme } from "../../../src/core/dungeon/Prop";

/** A dungeon's furniture on one line, as tools/FixtureExporter writes it. */
export function furnitureLine(grid: DungeonGrid): string {
  const themes = [...grid.themes].sort(([a], [b]) => a - b).map(([room, theme]) => `${room}:${RoomTheme[theme]}`);
  const props = grid.props.map((p) => [PropKind[p.kind], p.variant, p.cell.x, p.cell.y, Facing[p.facing], p.count].join(","));
  return `${themes.join(" ")} | ${props.join(" ")}`;
}

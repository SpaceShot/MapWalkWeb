import { CellType } from "./CellType";
import type { DungeonGrid } from "./DungeonGrid";

/**
 * The grid as plain text, one character per cell, for conformance tests and the debug page. C#: `GridText`.
 * ```
 *   #  rock          +  door           >  stairs down    ^  trap
 *   .  floor         S  secret door    <  stairs up      O  pit
 * ```
 */
export function drawGridText(grid: DungeonGrid): string {
  let text = "";
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) text += cellSymbol(grid.get(x, y));
    text += "\n";
  }
  return text;
}

export function cellSymbol(cell: CellType): string {
  switch (cell) {
    case CellType.Rock: return "#";
    case CellType.Floor: return ".";
    case CellType.Door: return "+";
    case CellType.SecretDoor: return "S";
    case CellType.StairsDown: return ">";
    case CellType.StairsUp: return "<";
    case CellType.Trap: return "^";
    case CellType.Pit: return "O";
  }
}

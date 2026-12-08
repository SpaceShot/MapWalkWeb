import { CellType, isDoor } from "../CellType";
import type { DungeonGrid } from "../DungeonGrid";
import type { GridPoint } from "../GridPoint";
import type { GenerationContext } from "./GenerationContext";

/** Puts traps and pits on plain corridor cells away from doors. */
export function hazardStage(context: GenerationContext): void {
  const grid = context.grid;
  const spots: GridPoint[] = [];
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++)
      if (context.isCorridor(x, y) && grid.get(x, y) === CellType.Floor && !nextToDoor(grid, x, y)) spots.push({ x, y });

  place(context, spots, CellType.Trap, context.settings.traps);
  place(context, spots, CellType.Pit, context.settings.pits);
}

function place(context: GenerationContext, spots: GridPoint[], hazard: CellType, count: number): void {
  for (let n = 0; n < count && spots.length > 0; n++) {
    const [spot] = spots.splice(context.random.nextMax(spots.length), 1);
    if (spot !== undefined) context.grid.setAt(spot, hazard);
  }
}

function nextToDoor(grid: DungeonGrid, x: number, y: number): boolean {
  return isDoor(grid.get(x - 1, y)) || isDoor(grid.get(x + 1, y)) || isDoor(grid.get(x, y - 1)) || isDoor(grid.get(x, y + 1));
}

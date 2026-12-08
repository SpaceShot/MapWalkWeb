import { CellType } from "../CellType";
import type { DungeonGrid } from "../DungeonGrid";
import type { GenerationContext } from "./GenerationContext";

/**
 * Turns door candidates into doors. A candidate becomes a door only if it looks like a doorway: open on two
 * opposite sides and rock on the other two.
 */
export function doorStage(context: GenerationContext): void {
  const { grid, doors } = context;
  // Fixed order (by y, then x) keeps it deterministic, whatever order the candidates were found in.
  const candidates = [...context.doorCandidates.values()].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  for (const p of candidates) {
    if (!isDoorwayShaped(grid, p.x, p.y)) continue;
    if (doors.some((d) => Math.abs(d.x - p.x) + Math.abs(d.y - p.y) <= 1)) continue; // no double doors
    grid.setAt(p, CellType.Door);
    doors.push(p);
  }
}

export function isDoorwayShaped(grid: DungeonGrid, x: number, y: number): boolean {
  const west = grid.isOpen(x - 1, y), east = grid.isOpen(x + 1, y);
  const north = grid.isOpen(x, y - 1), south = grid.isOpen(x, y + 1);
  return (west && east && !north && !south) || (north && south && !west && !east);
}

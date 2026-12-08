import { CellType } from "../CellType";
import type { GenerationContext } from "./GenerationContext";

/** Stairs up in the middle of the first room, stairs down in the middle of the last. */
export function stairsStage(context: GenerationContext): void {
  const first = context.rooms[0], last = context.rooms.at(-1); // C#: Rooms[0], Rooms[^1]
  if (first === undefined || last === undefined) return;
  context.grid.setAt(first.center, CellType.StairsUp);
  context.grid.setAt(last.center, CellType.StairsDown);
}

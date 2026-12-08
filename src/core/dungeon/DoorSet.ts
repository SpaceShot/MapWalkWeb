import { isDoor } from "./CellType";
import type { DungeonGrid } from "./DungeonGrid";
import { pointKey, type GridPoint } from "./GridPoint";

/**
 * Which doors are open. C#: `DoorSet.cs`. Game state (it would be shared over a network), separate from the
 * grid, which never changes after generation, and from the door animation, which is only drawing.
 * Secret doors are doors too; they just look like wall while closed.
 */
export class DoorSet {
  /** pointKey -> { cell, open }. A Map keeps insertion order (reading order here), like the C# Dictionary. */
  private readonly open = new Map<string, { cell: GridPoint; open: boolean }>();

  constructor(grid: DungeonGrid) {
    for (let y = 0; y < grid.height; y++)
      for (let x = 0; x < grid.width; x++)
        if (isDoor(grid.get(x, y))) this.open.set(pointKey({ x, y }), { cell: { x, y }, open: false }); // every door starts closed
  }

  get doors(): GridPoint[] {
    return [...this.open.values()].map((d) => d.cell);
  }

  isDoor(cell: GridPoint): boolean {
    return this.open.has(pointKey(cell));
  }

  isOpen(cell: GridPoint): boolean {
    return this.open.get(pointKey(cell))?.open ?? false;
  }

  setOpen(cell: GridPoint, open: boolean): void {
    const door = this.open.get(pointKey(cell));
    if (door) door.open = open;
  }
}

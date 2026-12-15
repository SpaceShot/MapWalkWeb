import type { DungeonGrid } from "./DungeonGrid";
import { cellKey, type GridPoint } from "./GridPoint";
import { chestCell } from "./StartRoom";

/**
 * Where the chests are and which are open. C#: `ChestSet.cs`. Game state, like DoorSet: the renderer only asks
 * "is this one open?" and draws the matching model.
 */
export class ChestSet {
  // Every chest is in here from the start, like the doors in DoorSet, so opening one only changes a value.
  private readonly open = new Map<number, boolean>();

  constructor(readonly chests: readonly GridPoint[]) {
    for (const cell of chests) this.open.set(cellKey(cell.x, cell.y), false);
  }

  /** A world without chests. */
  static get none(): ChestSet {
    return new ChestSet([]);
  }

  /** One chest in the first room (`chestCell`), or none if there's no free floor for it. */
  static inStartRoom(grid: DungeonGrid): ChestSet {
    const cell = chestCell(grid);
    return new ChestSet(cell ? [cell] : []);
  }

  isOpen(cell: GridPoint): boolean {
    return this.open.get(cellKey(cell.x, cell.y)) ?? false;
  }

  /** Opens or closes the chest in `cell`; ignored if there is none. */
  setOpen(cell: GridPoint, open: boolean): void {
    const key = cellKey(cell.x, cell.y);
    if (this.open.has(key)) this.open.set(key, open);
  }
}

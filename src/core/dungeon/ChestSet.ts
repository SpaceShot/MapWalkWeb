import type { FloorVector } from "../Facing";
import type { DungeonGrid } from "./DungeonGrid";
import { cellKey, type GridPoint } from "./GridPoint";
import { PropKind } from "./Prop";
import { itemCentre } from "./PropLayout";

/** A chest's cell, and where in that cell it stands: against its wall, not in the middle. */
export interface Chest {
  readonly cell: GridPoint;
  readonly spot: FloorVector;
}

/**
 * Which chests are open. C#: `ChestSet.cs`. Game state, like DoorSet: where the chests stand comes from the dungeon
 * (`grid.props`) and never changes; open or closed does. The renderer only asks "is this one open?" and draws the
 * matching model.
 */
export class ChestSet {
  // Every chest is in here from the start, like the doors in DoorSet, so opening one only changes a value.
  private readonly open = new Map<number, boolean>();

  /** The chests, in a fixed order. */
  readonly chests: readonly Chest[];

  /** Every chest in the dungeon, all closed. */
  constructor(grid: DungeonGrid) {
    this.chests = grid.props.filter((p) => p.kind === PropKind.Chest).map((p) => ({ cell: p.cell, spot: itemCentre(p, 0) }));
    for (const { cell } of this.chests) this.open.set(cellKey(cell.x, cell.y), false);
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

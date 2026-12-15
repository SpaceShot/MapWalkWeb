import { CellType } from "../dungeon/CellType";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { cellKey, type GridPoint } from "../dungeon/GridPoint";
import { Tuning } from "./Tuning";

/**
 * How far open each door looks (0..1). C#: `DoorAnimator.cs`. The DoorSet says whether a door IS open; this
 * eases the picture toward that over a fraction of a second. Purely visual.
 *
 * The doors are kept in plain arrays, one slot per door, so `update` runs through them without making garbage:
 * ```
 *   cells      [ (12,7) (16,7) (36,8) ... ]     which door each slot is
 *   seconds    [  0.45   0.45   1.2   ... ]     how long it takes to open (secret doors are slower)
 *   openness   [  0      0.4    1     ... ]     how far open it is now
 *   slot       cell (36,8) -> 2                  find a door's slot (for eased)
 * ```
 */
export class DoorAnimator {
  private readonly cells: readonly GridPoint[];
  private readonly seconds: readonly number[];
  private readonly openness: number[]; // every door starts shut
  private readonly slot = new Map<number, number>();

  constructor(grid: DungeonGrid, private readonly doors: DoorSet) {
    this.cells = doors.doors;
    this.seconds = this.cells.map((cell) => grid.at(cell) === CellType.SecretDoor ? Tuning.secretDoorOpenSeconds : Tuning.doorOpenSeconds);
    this.openness = this.cells.map(() => 0);
    this.cells.forEach((cell, i) => this.slot.set(cellKey(cell.x, cell.y), i));
  }

  update(seconds: number): void {
    this.cells.forEach((cell, i) => {
      const target = this.doors.isOpen(cell) ? 1 : 0;
      const step = seconds / (this.seconds[i] ?? 1);
      const current = this.openness[i] ?? 0;
      this.openness[i] = current < target ? Math.min(target, current + step) : Math.max(target, current - step);
    });
  }

  /** Skips the animation: every door jumps to where it's heading (used by still shots). */
  settle(): void {
    this.cells.forEach((cell, i) => { this.openness[i] = this.doors.isOpen(cell) ? 1 : 0; });
  }

  /**
   * Openness with an ease-in-out curve, so doors start and stop gently. An arrow function in a field, not a method:
   * the renderer is handed `doorAnimator.eased` itself, made once, instead of a new `(cell) => ...` every frame.
   */
  readonly eased = (cell: GridPoint): number => {
    const t = this.openness[this.slot.get(cellKey(cell.x, cell.y)) ?? -1] ?? 0;
    return t * t * (3 - 2 * t);
  };
}

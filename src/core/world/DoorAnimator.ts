import { CellType } from "../dungeon/CellType";
import type { DoorSet } from "../dungeon/DoorSet";
import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { pointKey, type GridPoint } from "../dungeon/GridPoint";
import { Tuning } from "./Tuning";

/**
 * How far open each door looks (0..1). C#: `DoorAnimator.cs`. The DoorSet says whether a door IS open; this
 * eases the picture toward that over a fraction of a second. Purely visual.
 */
export class DoorAnimator {
  private readonly openness = new Map<string, { cell: GridPoint; t: number }>();

  constructor(private readonly grid: DungeonGrid, private readonly doors: DoorSet) {
    for (const cell of doors.doors) this.openness.set(pointKey(cell), { cell, t: 0 });
  }

  update(seconds: number): void {
    for (const door of this.openness.values()) {
      const duration = this.grid.at(door.cell) === CellType.SecretDoor ? Tuning.secretDoorOpenSeconds : Tuning.doorOpenSeconds;
      const target = this.doors.isOpen(door.cell) ? 1 : 0;
      const step = seconds / duration;
      door.t = door.t < target ? Math.min(target, door.t + step) : Math.max(target, door.t - step);
    }
  }

  /** Skips the animation: every door jumps to where it's heading (used by still shots). */
  settle(): void {
    for (const door of this.openness.values()) door.t = this.doors.isOpen(door.cell) ? 1 : 0;
  }

  /** Openness with an ease-in-out curve, so doors start and stop gently. */
  eased(cell: GridPoint): number {
    const t = this.openness.get(pointKey(cell))?.t ?? 0;
    return t * t * (3 - 2 * t);
  }
}

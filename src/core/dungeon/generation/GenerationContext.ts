import type { DotNetRandom } from "../../DotNetRandom";
import type { DungeonGrid } from "../DungeonGrid";
import type { GeneratorSettings } from "../GeneratorSettings";
import { pointKey, type GridPoint } from "../GridPoint";
import type { Room } from "../Room";

/**
 * What the stages share while one dungeon is being built: the grid, the settings, the one random number
 * generator, and notes one stage leaves for a later one. C#: `GenerationContext`.
 */
export class GenerationContext {
  /** True for cells carved by a corridor (not room floor). Hazards go only on these. */
  readonly corridor: Uint8Array;

  /** Cells just outside a room where a corridor crosses its edge: possible doors (keyed by pointKey). */
  readonly doorCandidates = new Map<string, GridPoint>();

  /** Every door placed, in placement order. */
  readonly doors: GridPoint[] = [];

  constructor(
    readonly grid: DungeonGrid,
    readonly settings: GeneratorSettings,
    /** The only source of randomness. A stage must never create its own. */
    readonly random: DotNetRandom,
  ) {
    this.corridor = new Uint8Array(grid.width * grid.height);
  }

  get rooms(): Room[] {
    return this.grid.rooms;
  }

  isCorridor(x: number, y: number): boolean {
    return this.corridor[y * this.grid.width + x] === 1;
  }

  markCorridor(p: GridPoint): void {
    this.corridor[p.y * this.grid.width + p.x] = 1;
  }

  addDoorCandidate(p: GridPoint): void {
    this.doorCandidates.set(pointKey(p), p);
  }
}

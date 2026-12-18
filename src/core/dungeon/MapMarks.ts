import type { DungeonGrid } from "./DungeonGrid";
import { PropKind, type Prop } from "./Prop";

/** One furniture symbol on the pencil map. */
export interface MapMark {
  /** The piece the symbol is drawn on. */
  readonly prop: Prop;
  /** How many pieces it stands for (itself included). */
  readonly covers: number;
}

/*
 * Decides which furniture gets a symbol on the map. C#: `MapMarks.cs`. The dungeon knows every barrel; a mapper doesn't
 * draw every barrel, they write "barrels around here". So crates and barrels are summed up: one symbol for all of that
 * kind within `reach` squares of it, in the same room. Tables, altars, statues and chests are landmarks and keep a
 * symbol each.
 *
 *      the dungeon            the map
 *     ###########           ###########
 *     #B.BB..C.C#           #..b.....c#      b = "barrels here", c = "crates here"
 *     #.........#    ->     #.........#
 *     #....T....#           #....T....#
 *     ###########           ###########
 *
 * The map leaves things out but never lies: a symbol always sits on a piece that is really there, and every piece has
 * its symbol within reach. Nothing is stored: the marks are worked out from the dungeon when the map is drawn.
 */

/** How far a symbol speaks for its kind, in squares (diagonals count as one). 0 = only for itself. */
export function reach(kind: PropKind): number {
  return kind === PropKind.Crate || kind === PropKind.Barrel ? 2 : 0;
}

/** The dungeon's symbols, in the order they're drawn. C#: `MapMarks.Of`. */
export function mapMarks(grid: DungeonGrid): MapMark[] {
  const marks: MapMark[] = [];
  let left = [...grid.props];
  for (;;) {
    // Put the next symbol on the piece that speaks for the most pieces not yet covered (a tie: the first one).
    let best: MapMark | undefined;
    for (const prop of left) {
      const covers = left.filter((other) => speaksFor(grid, prop, other)).length;
      if (!best || covers > best.covers) best = { prop, covers };
    }
    if (!best) return marks;
    const { prop } = best;
    marks.push(best);
    left = left.filter((other) => !speaksFor(grid, prop, other));
  }
}

/** True if a symbol on `mark` also stands for `other`. */
export function speaksFor(grid: DungeonGrid, mark: Prop, other: Prop): boolean {
  return mark.kind === other.kind &&
    Math.max(Math.abs(mark.cell.x - other.cell.x), Math.abs(mark.cell.y - other.cell.y)) <= reach(mark.kind) &&
    grid.roomAt(mark.cell.x, mark.cell.y) === grid.roomAt(other.cell.x, other.cell.y);
}

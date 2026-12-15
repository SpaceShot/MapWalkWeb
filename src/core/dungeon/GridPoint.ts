/** A cell coordinate on the grid. X goes right (east), Y goes down (south). C#: `record struct GridPoint`. */
export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

export function point(x: number, y: number): GridPoint {
  return { x, y };
}

export function samePoint(a: GridPoint, b: GridPoint): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * A key for Map and Set. C# compares record structs by value, so `HashSet<GridPoint>` just works;
 * JavaScript's Map and Set compare objects by reference (two `{x: 1, y: 2}` are different keys),
 * so we key them by a string instead. Fine while generating; in code that runs every frame, use `cellKey`.
 */
export function pointKey(p: GridPoint): string {
  return `${p.x},${p.y}`;
}

/**
 * The same job for code that runs every frame: one whole number per cell. Building a string makes garbage, and the
 * player's collision check looks up 50 cells a frame; a number costs nothing (docs/HOW-IT-WORKS.md 10.8).
 */
export function cellKey(x: number, y: number): number {
  return y * 65536 + x;
}

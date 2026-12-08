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
 * so we key them by a string instead.
 */
export function pointKey(p: GridPoint): string {
  return `${p.x},${p.y}`;
}

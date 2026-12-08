import type { DungeonGrid } from "../dungeon/DungeonGrid";
import { pointKey, samePoint, type GridPoint } from "../dungeon/GridPoint";

const steps: readonly GridPoint[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

/**
 * Shortest paths on the grid, moving north/south/east/west one cell at a time. C#: `GridPath.cs`.
 * Breadth-first search: explore every cell 1 step away, then 2 steps, ... so the first time we reach the goal we got
 * there in the fewest steps. Plenty for a grid this size (64 x 48).
 *
 * Returns the cells to walk through after `from`, ending at `to`; undefined if unreachable.
 */
export function findPath(grid: DungeonGrid, from: GridPoint, to: GridPoint, canEnter: (cell: GridPoint) => boolean): GridPoint[] | undefined {
  if (samePoint(from, to)) return [];
  const cameFrom = new Map<string, GridPoint>([[pointKey(from), from]]);
  const frontier: GridPoint[] = [from]; // a queue: read from `head`, add at the end (C#: Queue<T>)
  for (let head = 0; head < frontier.length; head++) {
    const cell = frontier[head] as GridPoint;
    for (const step of steps) {
      const next = { x: cell.x + step.x, y: cell.y + step.y };
      if (cameFrom.has(pointKey(next)) || !grid.inBounds(next.x, next.y) || !canEnter(next)) continue;
      cameFrom.set(pointKey(next), cell);
      if (samePoint(next, to)) return backtrack(cameFrom, from, to);
      frontier.push(next);
    }
  }
  return undefined;
}

function backtrack(cameFrom: Map<string, GridPoint>, from: GridPoint, to: GridPoint): GridPoint[] {
  const path: GridPoint[] = [];
  for (let cell = to; !samePoint(cell, from); cell = cameFrom.get(pointKey(cell)) ?? from) path.push(cell);
  return path.reverse();
}

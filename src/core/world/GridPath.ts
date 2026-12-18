import type { DungeonGrid } from "../dungeon/DungeonGrid";
import type { GridPoint } from "../dungeon/GridPoint";

const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const NotVisited = -1;

/**
 * Shortest paths on the grid, moving north, south, east or west one cell at a time. C#: `GridPath.cs`.
 *
 * Breadth-first search: explore every cell 1 step away, then 2 steps, and so on, so the first time we reach the goal we
 * got there in the fewest steps. Plenty for a grid this size.
 * ```
 *     3 2 3 4        the numbers are steps from S; the search spreads like water
 *     2 1 2 #
 *     1 S 1 #  G     from G, follow "where did I come from?" back to S, and you have the path
 * ```
 * Characters plan trips in the middle of play, so a search makes no garbage: it reuses two arrays with one slot per
 * cell. A cell's slot number is `y * width + x`.
 */
export class GridPath {
  private readonly cameFrom: Int32Array; // the slot we reached each cell from
  private readonly frontier: Int32Array; // a queue: each cell joins at most once, so it always fits

  constructor(private readonly grid: DungeonGrid) {
    this.cameFrom = new Int32Array(grid.width * grid.height);
    this.frontier = new Int32Array(grid.width * grid.height);
  }

  /** The most steps a path can have: an array this long fits any path. */
  get maxSteps(): number {
    return this.cameFrom.length;
  }

  /**
   * Writes the slots of the cells to walk through after `from`, ending at `to`, into `path`. Returns how many there
   * are: 0 if already there, -1 if it can't be reached.
   */
  find(from: GridPoint, to: GridPoint, canEnter: (x: number, y: number) => boolean, path: Int32Array): number {
    const { grid, cameFrom, frontier } = this, { width } = grid;
    const start = from.y * width + from.x, goal = to.y * width + to.x;
    if (start === goal) return 0;
    cameFrom.fill(NotVisited);
    cameFrom[start] = start;
    frontier[0] = start;
    for (let head = 0, tail = 1; head < tail; head++) {
      const slot = frontier[head] ?? start, cellX = slot % width, cellY = Math.trunc(slot / width);
      for (const [stepX, stepY] of steps) {
        const x = cellX + stepX, y = cellY + stepY, next = y * width + x;
        if (!grid.inBounds(x, y) || cameFrom[next] !== NotVisited || !canEnter(x, y)) continue;
        cameFrom[next] = slot;
        if (next === goal) return this.backtrack(start, goal, path);
        frontier[tail++] = next;
      }
    }
    return -1;
  }

  /** The cell with this slot number. */
  cellAt(slot: number): GridPoint {
    return { x: slot % this.grid.width, y: Math.trunc(slot / this.grid.width) };
  }

  /** Follows the trail back from the goal: once to count the steps, once to write them in walking order. */
  private backtrack(start: number, goal: number, path: Int32Array): number {
    let length = 0;
    for (let slot = goal; slot !== start; slot = this.cameFrom[slot] ?? start) length++;
    let i = length;
    for (let slot = goal; slot !== start; slot = this.cameFrom[slot] ?? start) path[--i] = slot;
    return length;
  }
}

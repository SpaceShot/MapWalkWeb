import type { DungeonGrid } from "./DungeonGrid";

/*
 * Flood fills: what can be walked to? C#: part of `DungeonChecks`. A file of its own here, because the generator needs
 * it too (furniture is tried, and taken back if it blocks the way) and DungeonChecks needs the generator: the two files
 * would import each other.
 */

/** Flood fill from the first room's centre, then count open cells it didn't reach. */
export function countUnreachable(grid: DungeonGrid): number {
  return countUnreached(grid, openCells(grid));
}

/**
 * Rule: furniture never blocks the way. Counts open cells without furniture that can't be reached when you can't walk
 * through furniture (and that could be reached without it).
 */
export function countCutOffByFurniture(grid: DungeonGrid): number {
  const walkable = openCells(grid);
  const withoutFurniture = countUnreached(grid, walkable);
  for (const { cell } of grid.props) walkable[cell.y * grid.width + cell.x] = 0;
  return countUnreached(grid, walkable) - withoutFurniture;
}

/** 1 for every open cell, 0 for rock; cell (x, y) is at y * width + x. */
function openCells(grid: DungeonGrid): Uint8Array {
  const open = new Uint8Array(grid.width * grid.height);
  for (let y = 0, slot = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++, slot++) if (grid.isOpen(x, y)) open[slot] = 1;
  return open;
}

/** The generator runs this twice for every piece it tries, so it works on plain numbers: no text keys, no lookups. */
function countUnreached({ width, height, rooms }: DungeonGrid, walkable: Uint8Array): number {
  const [first] = rooms;
  if (first === undefined) return 0;
  const left = walkable.slice(); // a cell is crossed off when the fill reaches it; what's left over wasn't reached
  const queue = new Int32Array(width * height + 1); // each cell joins at most once (and the start, whatever it is)
  let tail = 0;
  const visit = (slot: number): void => {
    if (left[slot] !== 1) return;
    left[slot] = 0;
    queue[tail++] = slot;
  };

  const start = first.center.y * width + first.center.x;
  left[start] = 0;
  queue[tail++] = start;
  for (let head = 0; head < tail; head++) {
    const slot = queue[head] ?? 0, x = slot % width;
    if (x + 1 < width) visit(slot + 1);
    if (x > 0) visit(slot - 1);
    visit(slot + width); // past the top or bottom there's nothing in the array, so nothing to visit
    visit(slot - width);
  }
  return left.reduce((sum, cell) => sum + cell, 0);
}

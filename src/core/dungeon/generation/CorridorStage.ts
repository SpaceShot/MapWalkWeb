import { CellType } from "../CellType";
import { samePoint, type GridPoint } from "../GridPoint";
import type { Room } from "../Room";
import type { GenerationContext } from "./GenerationContext";

/** Joins the rooms with L-shaped corridors and notes where each corridor crosses a room edge (a possible door). */
export function corridorStage(context: GenerationContext): void {
  for (const [a, b] of chooseConnections(context))
    carveCorridor(context, a.center, b.center, context.random.nextMax(2) === 0);
}

/**
 * A minimum spanning tree over room centres (Prim's algorithm, Manhattan distance) so every room is reachable
 * with short corridors, plus a few random extra links to make loops.
 *
 * Order matters for determinism: C#'s `HashSet<Room>` (never removed from) iterates in insertion order, and so
 * does JavaScript's Set, so ties are broken the same way in both.
 */
function chooseConnections(context: GenerationContext): [Room, Room][] {
  const rooms = context.rooms;
  const first = rooms[0];
  if (first === undefined) return [];
  const links: [Room, Room][] = [];
  const connected = new Set<Room>([first]);
  while (connected.size < rooms.length) {
    let best: [Room, Room] = [first, first]; // always replaced: some room is still unconnected
    let bestDistance = Number.MAX_SAFE_INTEGER;
    for (const a of connected) {
      for (const b of rooms) {
        if (connected.has(b)) continue;
        const d = Math.abs(a.center.x - b.center.x) + Math.abs(a.center.y - b.center.y);
        if (d < bestDistance) [bestDistance, best] = [d, [a, b]];
      }
    }
    links.push(best);
    connected.add(best[1]);
  }

  for (let i = 0; i < context.settings.extraLoops && rooms.length > 2; i++) {
    const a = rooms[context.random.nextMax(rooms.length)];
    const b = rooms[context.random.nextMax(rooms.length)];
    if (a !== undefined && b !== undefined && a !== b) links.push([a, b]);
  }
  return links;
}

/**
 * Carves an L-shaped corridor between two points. Wherever the path crosses a room edge,
 * the first cell outside the room is remembered as a possible door.
 */
function carveCorridor(context: GenerationContext, from: GridPoint, to: GridPoint, horizontalFirst: boolean): void {
  const grid = context.grid;
  const corner = horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  let previous = from;
  for (const cell of [...line(from, corner), ...line(corner, to)]) {
    if (samePoint(cell, previous)) continue;

    const previousInRoom = grid.roomAt(previous.x, previous.y) !== undefined;
    const cellInRoom = grid.roomAt(cell.x, cell.y) !== undefined;
    if (!cellInRoom) {
      grid.setAt(cell, CellType.Floor);
      context.markCorridor(cell);
    }
    if (previousInRoom !== cellInRoom) context.addDoorCandidate(cellInRoom ? previous : cell);

    previous = cell;
  }
}

/** Cells from a to b inclusive, along one axis (a and b share an x or a y). C# uses `yield return`; so do we. */
function* line(a: GridPoint, b: GridPoint): Generator<GridPoint> {
  const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
  let p = a;
  yield p;
  while (!samePoint(p, b)) {
    p = { x: p.x + dx, y: p.y + dy };
    yield p;
  }
}

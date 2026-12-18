import { DotNetRandom } from "../core/DotNetRandom";
import { CellType } from "../core/dungeon/CellType";
import type { DungeonGrid } from "../core/dungeon/DungeonGrid";
import { pointKey, type GridPoint } from "../core/dungeon/GridPoint";
import { mapMarks } from "../core/dungeon/MapMarks";
import { isNorthSouth, PropKind } from "../core/dungeon/Prop";
import { add, f, scale, v2, type V2 } from "./Float32";
import type { MapSink } from "./MapSink";
import { MapSymbols } from "./MapSymbols";
import { paintPaper } from "./PaperTexture";
import { PencilPen } from "./PencilPen";
import { drawText, measureWidth } from "./StrokeFont";

/** Pixels per grid cell on the map. */
export const CellSize = 32;
/** Blank paper around the dungeon, in pixels. */
export const Margin = 2 * CellSize;

/** Top-left pixel of grid cell (x, y) on the map. */
export function cellCorner(x: number, y: number): V2 {
  return v2(Margin + x * CellSize, Margin + y * CellSize);
}

export function mapSize(grid: DungeonGrid): { width: number; height: number } {
  return { width: grid.width * CellSize + 2 * Margin, height: grid.height * CellSize + 2 * Margin };
}

/**
 * Draws the whole dungeon as a pencil map. C#: `PencilMapRenderer.Render`. Returns the paper's pixels; every
 * pencil stroke goes to `sink`, in the C# order, so `sink` draws them over the paper. The same seed always gives
 * the same drawing: the paper and the pen share one DotNetRandom made from the seed.
 */
export function drawPencilMap(grid: DungeonGrid, sink: MapSink): Uint8ClampedArray {
  const { width, height } = mapSize(grid);
  const random = new DotNetRandom((Math.imul(grid.seed, 7919) + 17) | 0); // C#: unchecked(seed * 7919 + 17)

  const paper = paintPaper(width, height, CellSize, Margin, Margin, random);
  const pen = new PencilPen(sink, random);
  const symbols = new MapSymbols(pen, CellSize);

  drawHatching(grid, symbols);
  drawWalls(grid, pen);
  drawSymbols(grid, symbols);
  drawRoomNumbers(grid, pen);
  drawSeed(grid, pen, width, height);
  drawFurniture(grid, symbols); // last: drawing it uses up wobble numbers, so anything after it would change too
  return paper;
}

/** Hatch every rock cell that touches an open cell (including diagonally). */
function drawHatching(grid: DungeonGrid, symbols: MapSymbols): void {
  for (let y = -1; y <= grid.height; y++)
    for (let x = -1; x <= grid.width; x++)
      if (!grid.isOpen(x, y) && touchesOpen(grid, x, y)) symbols.hatch(cellCorner(x, y));
}

function touchesOpen(grid: DungeonGrid, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (grid.isOpen(x + dx, y + dy)) return true;
  return false;
}

/**
 * A wall is any cell edge with open floor on one side and rock on the other. Neighbouring edges in a straight line
 * are joined into one long stroke. A closed secret door counts as wall too: the edge between it and its room,
 * so the room's wall line runs straight through it (the "S" is written on top later).
 */
function drawWalls(grid: DungeonGrid, pen: PencilPen): void {
  const secretEdges = secretDoorEdges(grid);
  const isWall = (a: GridPoint, b: GridPoint): boolean =>
    grid.isOpen(a.x, a.y) !== grid.isOpen(b.x, b.y) || secretEdges.has(`${pointKey(a)}|${pointKey(b)}`);

  // Horizontal edges: the line between row y-1 and row y.
  for (let y = 0; y <= grid.height; y++) {
    let runStart = -1;
    for (let x = 0; x <= grid.width; x++) {
      const wall = x < grid.width && isWall({ x, y: y - 1 }, { x, y });
      if (wall && runStart < 0) runStart = x;
      if (!wall && runStart >= 0) {
        wallLine(pen, cellCorner(runStart, y), cellCorner(x, y));
        runStart = -1;
      }
    }
  }
  // Vertical edges: the line between column x-1 and column x.
  for (let x = 0; x <= grid.width; x++) {
    let runStart = -1;
    for (let y = 0; y <= grid.height; y++) {
      const wall = y < grid.height && isWall({ x: x - 1, y }, { x, y });
      if (wall && runStart < 0) runStart = y;
      if (!wall && runStart >= 0) {
        wallLine(pen, cellCorner(x, runStart), cellCorner(x, y));
        runStart = -1;
      }
    }
  }
}

/** The edge between each secret door and its room, as "cell|cell" with the top/left cell first. */
function secretDoorEdges(grid: DungeonGrid): Set<string> {
  const edges = new Set<string>();
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++)
      if (grid.get(x, y) === CellType.SecretDoor) {
        const door = { x, y }, room = grid.doorRoomSide(door);
        const [first, second] = room.x < door.x || room.y < door.y ? [room, door] : [door, room];
        edges.add(`${pointKey(first)}|${pointKey(second)}`);
      }
  return edges;
}

function wallLine(pen: PencilPen, a: V2, b: V2): void {
  pen.line(a, b, { thickness: 2.7, darkness: 0.95, jitter: 1.0, overshoot: 3 });
}

function drawSymbols(grid: DungeonGrid, symbols: MapSymbols): void {
  for (let y = 0; y < grid.height; y++)
    for (let x = 0; x < grid.width; x++) {
      const corner = cellCorner(x, y);
      const eastWest = grid.isOpen(x - 1, y) && grid.isOpen(x + 1, y);
      switch (grid.get(x, y)) {
        case CellType.Door: symbols.door(corner, eastWest); break;
        case CellType.SecretDoor: symbols.secretDoor(secretDoorEdgeCenter(grid, { x, y })); break;
        case CellType.StairsUp: symbols.stairs(corner, false); break;
        case CellType.StairsDown: symbols.stairs(corner, true); break;
        case CellType.Trap: symbols.trap(corner); break;
        case CellType.Pit: symbols.pit(corner); break;
        default: break;
      }
    }
}

/**
 * Furniture, summed up by `mapMarks`: one symbol for the barrels around a spot, not one per barrel. The map draws the
 * kind only (a mapper writes "barrels", not which barrels), so variants never change the map.
 */
function drawFurniture(grid: DungeonGrid, symbols: MapSymbols): void {
  for (const { prop } of mapMarks(grid)) {
    const corner = cellCorner(prop.cell.x, prop.cell.y);
    switch (prop.kind) {
      case PropKind.Crate: symbols.crates(corner); break;
      case PropKind.Barrel: symbols.barrels(corner); break;
      case PropKind.Table: symbols.table(corner, isNorthSouth(prop.facing)); break;
      case PropKind.Altar: symbols.altar(corner, isNorthSouth(prop.facing)); break;
      case PropKind.Statue: symbols.statue(corner); break;
      case PropKind.Chest: symbols.chest(corner); break;
    }
  }
}

/** Middle of the wall line a secret door sits on (between the door cell and its room). */
function secretDoorEdgeCenter(grid: DungeonGrid, door: GridPoint): V2 {
  const room = grid.doorRoomSide(door);
  const half = v2(CellSize / 2, CellSize / 2);
  const doorCenter = add(cellCorner(door.x, door.y), half), roomCenter = add(cellCorner(room.x, room.y), half);
  return scale(add(doorCenter, roomCenter), 0.5);
}

function drawRoomNumbers(grid: DungeonGrid, pen: PencilPen): void {
  for (const room of grid.rooms) {
    const at = add(cellCorner(room.x, room.y), scale(v2(0.3, 0.25), CellSize));
    drawText(pen, String(room.number), at, f(CellSize * f(0.75)), 2.2);
  }
}

/** The seed, written small in the bottom-right margin like a page number. */
function drawSeed(grid: DungeonGrid, pen: PencilPen, width: number, height: number): void {
  const text = String(grid.seed);
  const h = f(CellSize * f(0.6));
  const at = v2(f(f(width - Margin / 2) - measureWidth(text, h)), f(f(height - Margin / 2) - f(h / 2)));
  drawText(pen, text, at, h, 1.4, 0.7);
}

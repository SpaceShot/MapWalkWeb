import { CellType, isOpen } from "./CellType";
import type { GridPoint } from "./GridPoint";
import type { Room } from "./Room";

/**
 * The dungeon itself: a width x height array of cells plus the list of rooms. The single source of truth:
 * the pencil map and the 3D world are both built from it. C#: `DungeonGrid`.
 *
 * C# stores `CellType[,]`, a 2D array. JavaScript has no 2D arrays, so the cells live in one flat
 * array, row after row: cell (x, y) is at `y * width + x`.
 */
export class DungeonGrid {
  readonly rooms: Room[] = [];
  private readonly cells: CellType[];

  constructor(readonly width: number, readonly height: number, readonly seed: number) {
    this.cells = new Array<CellType>(width * height).fill(CellType.Rock); // every cell starts as Rock
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Reading outside the grid returns Rock, so neighbour checks never need bounds tests. C#: `grid[x, y]`. */
  get(x: number, y: number): CellType {
    return this.inBounds(x, y) ? (this.cells[y * this.width + x] ?? CellType.Rock) : CellType.Rock;
  }

  set(x: number, y: number, cell: CellType): void {
    if (!this.inBounds(x, y)) throw new RangeError(`cell (${x}, ${y}) is outside the grid`);
    this.cells[y * this.width + x] = cell;
  }

  at(p: GridPoint): CellType {
    return this.get(p.x, p.y);
  }

  setAt(p: GridPoint, cell: CellType): void {
    this.set(p.x, p.y, cell);
  }

  isOpen(x: number, y: number): boolean {
    return isOpen(this.get(x, y));
  }

  /** The room containing the cell, or undefined for corridors and rock. */
  roomAt(x: number, y: number): Room | undefined {
    return this.rooms.find((r) => r.contains(x, y));
  }

  /**
   * For a door cell: the neighbour along the passage that belongs to a room. A closed secret door continues
   * that room's wall, both in 3D and on the map. If both or neither side is a room, the west/north one is used.
   */
  doorRoomSide(door: GridPoint): GridPoint {
    const eastWest = this.isOpen(door.x - 1, door.y) && this.isOpen(door.x + 1, door.y);
    const before = eastWest ? { x: door.x - 1, y: door.y } : { x: door.x, y: door.y - 1 };
    const after = eastWest ? { x: door.x + 1, y: door.y } : { x: door.x, y: door.y + 1 };
    return this.roomAt(before.x, before.y) !== undefined || this.roomAt(after.x, after.y) === undefined ? before : after;
  }
}

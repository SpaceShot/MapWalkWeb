import type { GridPoint } from "./GridPoint";

/**
 * A rectangular room. x/y is the top-left floor cell; right/bottom are exclusive.
 * `number` is the label written on the map (1, 2, 3...). C#: `record Room`.
 */
export class Room {
  constructor(
    readonly number: number,
    readonly x: number,
    readonly y: number,
    readonly width: number,
    readonly height: number,
  ) {}

  get right(): number { return this.x + this.width; }
  get bottom(): number { return this.y + this.height; }

  /** C# integer division `Width / 2` truncates; `Math.trunc` does the same for these positive sizes. */
  get center(): GridPoint {
    return { x: this.x + Math.trunc(this.width / 2), y: this.y + Math.trunc(this.height / 2) };
  }

  contains(x: number, y: number): boolean {
    return x >= this.x && x < this.right && y >= this.y && y < this.bottom;
  }

  /** True if the rooms overlap or come closer than `gap` cells. */
  isTooCloseTo(other: Room, gap: number): boolean {
    return this.x - gap < other.right && other.x - gap < this.right &&
      this.y - gap < other.bottom && other.y - gap < this.bottom;
  }

  /** C#'s `room with { Number = n }`. */
  withNumber(number: number): Room {
    return new Room(number, this.x, this.y, this.width, this.height);
  }
}

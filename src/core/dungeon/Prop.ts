import type { GridPoint } from "./GridPoint";

/** What a piece of furniture is. The map draws one symbol per kind. C#: `PropKind` in `Prop.cs`. */
export enum PropKind { Crate, Barrel, Table, Altar, Statue, Chest }

/** What a room is for. Most rooms have no theme: a themed room should stand out. C#: `RoomTheme`. */
export enum RoomTheme { None, Storeroom, Shrine }

/**
 * The way the front of a piece of furniture faces, on the grid's compass (north = -y). C#: `Facing`. Four fixed
 * directions, unlike the player's yaw, which is any angle (that maths is in `core/Facing.ts`).
 */
export enum Facing { North, East, South, West }

/**
 * Furniture in one cell: `count` things of one kind, standing side by side (three barrels against a wall). `variant`
 * picks which model of that kind to draw (always 0 until a kind has more than one); the map ignores it. Where each
 * item stands is worked out by `PropLayout`, so collision and the 3D world agree. C#: `record struct Prop`.
 */
export interface Prop {
  readonly kind: PropKind;
  readonly variant: number;
  readonly cell: GridPoint;
  readonly facing: Facing;
  readonly count: number;
}

const steps: Readonly<Record<Facing, GridPoint>> = {
  [Facing.North]: { x: 0, y: -1 },
  [Facing.East]: { x: 1, y: 0 },
  [Facing.South]: { x: 0, y: 1 },
  [Facing.West]: { x: -1, y: 0 },
};

/** One step in this direction on the grid (x east, y south). C#: the extension property `facing.Step`. */
export function stepOf(facing: Facing): GridPoint {
  return steps[facing];
}

const clockwise = [Facing.North, Facing.East, Facing.South, Facing.West];

/** This many quarter turns clockwise. C#: `(Facing)(((int)facing + turns) % 4)`. */
export function turned(facing: Facing, turns: number): Facing {
  return clockwise[(facing + turns) % 4] ?? facing;
}

/** C#: `facing.Opposite`. */
export function opposite(facing: Facing): Facing {
  return turned(facing, 2);
}

export function isNorthSouth(facing: Facing): boolean {
  return facing === Facing.North || facing === Facing.South;
}

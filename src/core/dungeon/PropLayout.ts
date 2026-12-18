import type { FloorVector } from "../Facing";
import { boxFromCorners, type Box2 } from "../world/Box2";
import { Tuning } from "../world/Tuning";
import { PropKind, stepOf, type Prop } from "./Prop";

/*
 * Where the items of a Prop stand inside their cell, and the box the player bumps into. C#: `PropLayout.cs`. One place
 * for this, so collision and the 3D world can't disagree.
 *
 * Against a wall (everything but tables): the items stand in a row along the wall behind them, a hand's width from it,
 * facing into the room. In the middle of a room (a table): one item, centred.
 *
 *      wall behind (the prop faces away from it)
 *     ##################
 *     #  (B)  (B)  (B) #   row along the wall, `spacing` apart
 *     #                #
 *     #    open floor  #   the player can still walk here
 *     #                #
 *
 * The player bumps into these boxes, and a replay must end in the same place in both games, so every step is rounded
 * to a 32-bit float, as in C# (step W9).
 */
const f = Math.fround;

/** Size and spacing of one item, in cells (1 cell = 10 ft). */
export interface Shape {
  readonly width: number;
  readonly depth: number;
  readonly spacing: number;
  readonly maxCount: number;
  readonly againstWall: boolean;
}

function shape(width: number, depth: number, spacing: number, maxCount: number, againstWall = true): Shape {
  return { width: f(width), depth: f(depth), spacing: f(spacing), maxCount, againstWall };
}

const shapes: Readonly<Record<PropKind, Shape>> = {
  [PropKind.Crate]: shape(Tuning.crateWidth, Tuning.crateWidth, 0.39, 2),
  [PropKind.Barrel]: shape(Tuning.barrelWidth, Tuning.barrelWidth, 0.26, 3),
  [PropKind.Altar]: shape(Tuning.altarWidth, f(Tuning.altarWidth) * f(0.5714), 0, 1),
  [PropKind.Chest]: shape(Tuning.chestWidth, Tuning.chestWidth, 0, 1), // as deep as wide: the open lid needs it
  [PropKind.Statue]: shape(Tuning.statueWidth, Tuning.statueWidth, 0, 1),
  [PropKind.Table]: shape(Tuning.tableLength, f(Tuning.tableLength) / 2, 0, 1, false),
};

export function shapeOf(kind: PropKind): Shape {
  return shapes[kind];
}

const GapToWall = f(0.04); // cells between an item and the wall behind it
const Margin = f(0.03); // the collision box is this much bigger than the items (they're turned a little)
const MaxTurn = f(0.15); // radians: things put down by hand aren't lined up perfectly

/** Where item `i` stands on the floor, in world X and Z. */
export function itemCentre(prop: Prop, i: number): FloorVector {
  const { depth, spacing, againstWall } = shapeOf(prop.kind);
  const front = stepOf(prop.facing);
  let x = f(prop.cell.x + 0.5), z = f(prop.cell.y + 0.5);
  if (againstWall) { // back against the wall
    const back = f(f(f(0.5) - GapToWall) - f(depth / 2));
    x = f(x - f(front.x * back));
    z = f(z - f(front.y * back));
  }
  // A quarter turn from the front is (-front.y, front.x): along the wall.
  const aside = f(spacing * f(i - (prop.count - 1) / 2));
  return { x: f(x + f(-front.y * aside)), z: f(z + f(front.x * aside)) };
}

/**
 * The direction item `i` faces, as a turn in radians about the up axis (0 = facing south, +Z), plus (for things people
 * put down) a small fixed wobble made from its cell, so the same dungeon always looks the same.
 */
export function itemYaw(prop: Prop, i: number): number {
  const front = stepOf(prop.facing);
  const yaw = f(Math.atan2(front.x, front.y)); // rotating +Z by yaw about Y gives (sin yaw, cos yaw)
  // Math.imul is C#'s int multiplication (it wraps around); `>>> 0` is the cast to uint.
  const h = (Math.imul(prop.cell.x, 73856093) ^ Math.imul(prop.cell.y, 19349663) ^ Math.imul(i, 83492791)) >>> 0;
  const wobble = f(f(f(f((h % 1000) / f(999)) * 2) - 1) * MaxTurn);
  switch (prop.kind) {
    case PropKind.Altar:
    case PropKind.Statue: return yaw; // carved in place and lined up: a crooked shrine looks like a mistake
    case PropKind.Chest: return yaw; // heavy, pushed flat against the wall: its open lid just clears it
    case PropKind.Table: return f(yaw + f(wobble / 3));
    default: return f(yaw + wobble);
  }
}

/** The box the player can't walk into: every item of the prop, with a small margin. */
export function footprint(prop: Prop): Box2 {
  const { width, depth } = shapeOf(prop.kind);
  const first = itemCentre(prop, 0), last = itemCentre(prop, prop.count - 1);
  // Half sizes along the row and front to back; turned into X and Z by which way the prop faces.
  const halfAlong = f(f(width / 2) + Margin), halfDeep = f(f(depth / 2) + Margin);
  const [hx, hz] = stepOf(prop.facing).x !== 0 ? [halfDeep, halfAlong] : [halfAlong, halfDeep];
  return boxFromCorners(
    f(Math.min(first.x, last.x) - hx), f(Math.min(first.z, last.z) - hz),
    f(Math.max(first.x, last.x) + hx), f(Math.max(first.z, last.z) + hz));
}

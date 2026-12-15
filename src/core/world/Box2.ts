/** An axis-aligned rectangle on the floor plane (world X and Z), used for collision. C#: `Box2`. */
export interface Box2 {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
}

export function box(minX: number, minZ: number, maxX: number, maxZ: number): Box2 {
  return { minX, minZ, maxX, maxZ };
}

/** Rounded to floats, like the C# one: replays depend on every last bit of the collision maths (step W9). */
export function boxAround(x: number, z: number, halfSize: number): Box2 {
  return box(Math.fround(x - halfSize), Math.fround(z - halfSize), Math.fround(x + halfSize), Math.fround(z + halfSize));
}

export function boxFromCorners(x0: number, z0: number, x1: number, z1: number): Box2 {
  return box(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
}

/** True if the boxes overlap (touching edges don't count). */
export function overlaps(a: Box2, b: Box2): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
}

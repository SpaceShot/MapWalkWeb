import type { Vector3Like } from "../core/Facing";

/** What we need to know about a model to stand it in the dungeon. */
export interface PropMeasure {
  readonly min: Vector3Like;
  readonly max: Vector3Like;
  readonly centreOfFeet: Vector3Like;
}

/**
 * Measures a model: its bounding box, and the middle of the part that touches the floor (every vertex in the lowest 1%
 * of its height). Feet stay put when a lid opens, so poses lined up by their feet don't jump; the middle of the whole
 * box would move. C#: `PropRenderer.CentreOfFeet`.
 * @param vertices x, y, z of every vertex in model space, one after the other
 */
export function measureProp(vertices: ArrayLike<number>): PropMeasure {
  const box = boundsOf(vertices, Number.POSITIVE_INFINITY);
  const footTop = box.min.y + (box.max.y - box.min.y) * 0.01;
  const feet = boundsOf(vertices, footTop);
  return { ...box, centreOfFeet: { x: (feet.min.x + feet.max.x) / 2, y: box.min.y, z: (feet.min.z + feet.max.z) / 2 } };
}

/** Model units to cells: makes the box's longer side on the floor `width` cells. */
export function scaleToWidth({ min, max }: PropMeasure, width: number): number {
  return width / Math.max(max.x - min.x, max.z - min.z);
}

/** The box around every vertex no higher than `top`. */
function boundsOf(vertices: ArrayLike<number>, top: number): { min: Vector3Like; max: Vector3Like } {
  const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (let i = 0; i + 2 < vertices.length; i += 3) {
    const x = vertices[i] ?? 0, y = vertices[i + 1] ?? 0, z = vertices[i + 2] ?? 0;
    if (y > top) continue;
    min.x = Math.min(min.x, x); min.y = Math.min(min.y, y); min.z = Math.min(min.z, z);
    max.x = Math.max(max.x, x); max.y = Math.max(max.y, y); max.z = Math.max(max.z, z);
  }
  return { min, max };
}

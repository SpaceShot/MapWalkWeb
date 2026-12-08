import { BufferGeometry, Float32BufferAttribute } from "three";
import type { Vector3Like } from "../core/Facing";

/**
 * Collects quads (two triangles each) and turns them into one three.js BufferGeometry. C#: `MeshBuilder.cs`.
 * Texture coordinates are in world units, so a texture covers exactly one 1 x 1 face and repeats on bigger ones.
 *
 * ```
 *  MonoGame                                   three.js
 *  List<VertexPositionNormalTexture>      ->  three Float32Arrays: position, normal, uv
 *  List<short> indices                    ->  geometry.setIndex(indices)
 *  Upload(): new VertexBuffer/IndexBuffer ->  build(): the GPU buffers are made on first draw
 * ```
 */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  get quadCount(): number {
    return this.indices.length / 6;
  }

  /**
   * Adds a flat four-cornered face. Give the corners in order around the edge (either direction) and the normal:
   * the direction the face looks, toward the viewer who should see it. The method picks the winding order.
   */
  addQuad(a: Vector3Like, b: Vector3Like, c: Vector3Like, d: Vector3Like, normal: Vector3Like): void {
    // Texture coordinates: u runs from a to b, v runs from d (top, v = 0) down to a, in world units.
    // So a wall given as bottom-left, bottom-right, top-right, top-left gets an upright texture.
    const uLength = distance(a, b), vLength = distance(a, d);
    const start = this.positions.length / 3;
    for (const [p, u, v] of [[a, 0, vLength], [b, uLength, vLength], [c, uLength, 0], [d, 0, 0]] as const) {
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.uvs.push(u, v);
    }

    // THE one line that differs from MonoGame. MonoGame draws triangles that look CLOCKWISE on screen; three.js
    // (like OpenGL) draws COUNTER-clockwise ones. cross(b - a, c - a) points toward a viewer who sees a, b, c
    // counter-clockwise; if that agrees with the normal, a-b-c is already front-facing for three.
    const ab = sub(b, a), ac = sub(c, a);
    const facing = dot(cross(ab, ac), normal) > 0;
    const [i0, i1, i2, i3] = [start, start + 1, start + 2, start + 3];
    if (facing) this.indices.push(i0, i1, i2, i0, i2, i3);
    else this.indices.push(i0, i2, i1, i0, i3, i2);
  }

  /** The faces of an axis-aligned box, normals outward. The bottom is optional (most boxes sit on the floor). */
  addBox(min: Vector3Like, max: Vector3Like, withBottom = false): void {
    const C = (x: number, y: number, z: number): Vector3Like => ({ x, y, z });
    const { x: x0, y: y0, z: z0 } = min, { x: x1, y: y1, z: z1 } = max;
    this.addQuad(C(x0, y1, z0), C(x1, y1, z0), C(x1, y1, z1), C(x0, y1, z1), Up);
    if (withBottom) this.addQuad(C(x0, y0, z0), C(x1, y0, z0), C(x1, y0, z1), C(x0, y0, z1), Down);
    this.addQuad(C(x0, y0, z0), C(x1, y0, z0), C(x1, y1, z0), C(x0, y1, z0), Forward); // -Z
    this.addQuad(C(x0, y0, z1), C(x1, y0, z1), C(x1, y1, z1), C(x0, y1, z1), Backward); // +Z
    this.addQuad(C(x0, y0, z0), C(x0, y0, z1), C(x0, y1, z1), C(x0, y1, z0), Left); // -X
    this.addQuad(C(x1, y0, z0), C(x1, y0, z1), C(x1, y1, z1), C(x1, y1, z0), Right); // +X
  }

  /** The geometry, or undefined if nothing was added. */
  build(): BufferGeometry | undefined {
    if (this.indices.length === 0) return undefined;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices); // three picks 16- or 32-bit indices for us
    return geometry;
  }
}

// XNA's named directions. Careful: XNA's Vector3.Forward is -Z and Backward is +Z.
export const Up: Vector3Like = { x: 0, y: 1, z: 0 };
export const Down: Vector3Like = { x: 0, y: -1, z: 0 };
export const Forward: Vector3Like = { x: 0, y: 0, z: -1 };
export const Backward: Vector3Like = { x: 0, y: 0, z: 1 };
export const Left: Vector3Like = { x: -1, y: 0, z: 0 };
export const Right: Vector3Like = { x: 1, y: 0, z: 0 };

export function sub(a: Vector3Like, b: Vector3Like): Vector3Like { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
export function negate(a: Vector3Like): Vector3Like { return { x: -a.x, y: -a.y, z: -a.z }; }
function dot(a: Vector3Like, b: Vector3Like): number { return a.x * b.x + a.y * b.y + a.z * b.z; }
function cross(a: Vector3Like, b: Vector3Like): Vector3Like {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}
function distance(a: Vector3Like, b: Vector3Like): number { return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); }

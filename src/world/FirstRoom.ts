import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from "three";

/**
 * The room from the C# World samples 1 and 2: six walls in bright colours with a pillar in the middle,
 * built by hand from triangles, the way MapWalk builds its dungeon.
 *
 * The room runs from (0, 0, 0) to (Width, Height, Depth). Same axes as MonoGame: right-handed,
 * +X right, +Y up, and "forward" is -Z.
 *
 * C# reference: `samples/world/02-LookAndWalk/RoomGame.cs`, `LoadContent`.
 */
export const RoomWidth = 6;
export const RoomHeight = 3;
export const RoomDepth = 8;

/** A colour from 0-255 bytes, like `new Color(r, g, b)` in MonoGame. */
function rgb(r: number, g: number, b: number): Color {
  return new Color(r / 255, g / 255, b / 255);
}

// MonoGame's named colours (the same numbers as the web's CSS colour names).
const Colors = {
  indianRed: rgb(205, 92, 92),
  steelBlue: rgb(70, 130, 180),
  goldenrod: rgb(218, 165, 32),
  seaGreen: rgb(46, 139, 87),
  gray: rgb(128, 128, 128),
  dimGray: rgb(105, 105, 105),
  orange: rgb(255, 165, 0),
  darkOrange: rgb(255, 140, 0),
};

/** Each wall is darker at the bottom: `Color.Lerp(c, Color.Black, 0.55f)`. */
function dim(c: Color): Color {
  return c.clone().multiplyScalar(0.45);
}

/**
 * Collects quads (two triangles each) into plain number arrays: the CPU side of a mesh.
 * `build()` turns them into a three.js `BufferGeometry`, which three uploads to the GPU as a
 * vertex buffer + index buffer the first time it's drawn.
 *
 * ```
 *    d -------- c      vertices: a b c d (4 corners)
 *    |        / |      triangles: (a, b, c) and (a, c, d), sharing the diagonal a-c
 *    |      /   |
 *    |    /     |      6 indices point into the 4 vertices
 *    a -------- b
 * ```
 */
class QuadBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  /**
   * Adds a four-cornered face. Corners go round the edge; a and b are the bottom pair (dimmer).
   * `normal` is the direction the face looks: toward the viewer who should see it.
   */
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, normal: Vector3, color: Color): void {
    const start = this.positions.length / 3;
    for (const p of [a, b, c, d]) this.positions.push(p.x, p.y, p.z);
    const bottom = dim(color);
    for (const col of [bottom, bottom, color, color]) this.colors.push(col.r, col.g, col.b);

    // Winding order. Each triangle has two sides; the GPU skips ("culls") the side facing away.
    // It decides by the order the corners appear ON SCREEN.
    //   MonoGame: clockwise = front (default CullCounterClockwise).
    //   three.js: counter-clockwise = front (OpenGL's and WebGL's default).
    // So this test is the C# one with the answer reversed. cross(b - a, c - a) points toward a viewer
    // who sees a, b, c counter-clockwise: if that's the side the normal says should be seen, the
    // corners are already in three's front-facing order; otherwise list them the other way round.
    const ccwTowardNormal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).dot(normal) > 0;
    const [i0, i1, i2, i3] = [start, start + 1, start + 2, start + 3];
    if (ccwTowardNormal) this.indices.push(i0, i1, i2, i0, i2, i3);
    else this.indices.push(i0, i2, i1, i0, i3, i2);
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

const P = (x: number, y: number, z: number) => new Vector3(x, y, z);

// MonoGame's direction names, for reading the C# side by side. Remember: Forward is -Z.
const Up = P(0, 1, 0), Down = P(0, -1, 0), Right = P(1, 0, 0), Left = P(-1, 0, 0);
const Forward = P(0, 0, -1), Backward = P(0, 0, 1);

/** The room's six faces. Their normals point INTO the room, because we look at them from inside. */
function roomGeometry(): BufferGeometry {
  const [W, H, D] = [RoomWidth, RoomHeight, RoomDepth];
  const q = new QuadBuilder();
  q.quad(P(0, 0, 0), P(W, 0, 0), P(W, H, 0), P(0, H, 0), Backward, Colors.indianRed); // north wall (z = 0)
  q.quad(P(0, 0, D), P(W, 0, D), P(W, H, D), P(0, H, D), Forward, Colors.steelBlue); //  south wall (z = D)
  q.quad(P(0, 0, 0), P(0, 0, D), P(0, H, D), P(0, H, 0), Right, Colors.goldenrod); //    west wall  (x = 0)
  q.quad(P(W, 0, 0), P(W, 0, D), P(W, H, D), P(W, H, 0), Left, Colors.seaGreen); //      east wall  (x = W)
  q.quad(P(0, 0, D), P(W, 0, D), P(W, 0, 0), P(0, 0, 0), Up, Colors.gray); //            floor
  q.quad(P(0, H, D), P(W, H, D), P(W, H, 0), P(0, H, 0), Down, Colors.dimGray); //       ceiling
  return q.build();
}

/** The pillar's four sides. Their normals point OUT, because we look at it from outside. */
function pillarGeometry(): BufferGeometry {
  const H = RoomHeight;
  const [X0, X1, Z0, Z1] = [2.6, 3.4, 2.6, 3.4];
  const q = new QuadBuilder();
  q.quad(P(X0, 0, Z0), P(X1, 0, Z0), P(X1, H, Z0), P(X0, H, Z0), Forward, Colors.orange);
  q.quad(P(X0, 0, Z1), P(X1, 0, Z1), P(X1, H, Z1), P(X0, H, Z1), Backward, Colors.orange);
  q.quad(P(X0, 0, Z0), P(X0, 0, Z1), P(X0, H, Z1), P(X0, H, Z0), Left, Colors.darkOrange);
  q.quad(P(X1, 0, Z0), P(X1, 0, Z1), P(X1, H, Z1), P(X1, H, Z0), Right, Colors.darkOrange);
  return q.build();
}

/** The room and the pillar as two meshes sharing one material (MonoGame: one BasicEffect). */
export interface FirstRoom {
  readonly room: Mesh;
  readonly pillar: Mesh;
  readonly material: MeshBasicMaterial;
}

export function createFirstRoom(): FirstRoom {
  // MeshBasicMaterial with vertexColors = BasicEffect with VertexColorEnabled and no lighting:
  // each pixel's colour is blended from its triangle's corner colours, nothing else.
  const material = new MeshBasicMaterial({ vertexColors: true });
  const room = new Mesh(roomGeometry(), material);
  const pillar = new Mesh(pillarGeometry(), material);

  // Draw order. three.js normally sorts solid meshes front to back by itself; renderOrder overrides
  // that. As in the C# sample, the pillar is drawn FIRST and the room second, so that with the depth
  // test off (Z) the room's far wall paints over the pillar.
  pillar.renderOrder = 0;
  room.renderOrder = 1;
  return { room, pillar, material };
}

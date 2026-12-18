import type { AnimationClip } from "./AnimationClip";
import type { BoneTransform } from "./BoneTransform";
import type { Skeleton } from "./Skeleton";
import type { Vec3 } from "./XnaMath";

/** A run of triangles drawn with one material: a texture (index into `images`, or -1) and a colour. C#: `ModelPart`. */
export interface ModelPart {
  readonly startIndex: number;
  readonly indexCount: number;
  readonly image: number;
  readonly baseColor: readonly [number, number, number, number];
}

/** A picture the model uses: inside the file (bytes), or a separate file next to it (uri, relative to the model). */
export type ModelImage = { readonly uri: string } | { readonly bytes: Uint8Array; readonly mimeType: string };

export interface Bounds { readonly min: Vec3; readonly max: Vec3 }

/**
 * Everything the game needs from a model file, with no graphics objects in it. C#: `ModelData.cs`.
 * The C# version keeps an array of vertex structs; here each vertex field is its own typed array, because that is
 * exactly what a three.js BufferGeometry (and WebGL) wants: one flat array per attribute.
 *
 *     vertex i:  position  positions[3i .. 3i+2]     joints   joints[4i .. 4i+3]   (bytes, like C#'s Joints4)
 *                normal    normals[3i .. 3i+2]       weights  weights[4i .. 4i+3]  (add up to 1)
 *                uv        uvs[2i .. 2i+1]
 */
export class ModelData {
  constructor(
    readonly name: string,
    readonly positions: Float32Array,
    readonly normals: Float32Array,
    readonly uvs: Float32Array,
    readonly joints: Uint8Array,
    readonly weights: Float32Array,
    readonly indices: Uint32Array,
    readonly parts: readonly ModelPart[],
    readonly images: readonly ModelImage[],
    readonly skeleton: Skeleton,
    /** Keyed by lower-case name (the C# dictionary ignores case); in file order. */
    readonly clips: ReadonlyMap<string, AnimationClip>,
  ) {}

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  /**
   * The model's box at rest, computed by actually skinning every vertex in the rest pose, so it is the size the
   * player will see (file units: glTF uses meters).
   */
  restBounds(): Bounds {
    return this.bounds(this.skeleton.restPose());
  }

  /** The model's box in a given pose (skinned on the CPU). */
  bounds(pose: readonly BoneTransform[]): Bounds {
    const skin = new Float64Array(this.skeleton.joints.length * 16);
    this.skeleton.computeSkin(pose, this.skeleton.makeWorldScratch(), skin);
    const min = { x: Infinity, y: Infinity, z: Infinity }, max = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (let i = 0; i < this.vertexCount; i++) {
      const p = this.skinPosition(i, skin);
      min.x = Math.min(min.x, p.x); min.y = Math.min(min.y, p.y); min.z = Math.min(min.z, p.z);
      max.x = Math.max(max.x, p.x); max.y = Math.max(max.y, p.y); max.z = Math.max(max.z, p.z);
    }
    return { min, max };
  }

  /** What the GPU does per vertex (the skinning shader), done on the CPU: blend the joints' skin matrices by weight. */
  skinPosition(vertex: number, skin: ArrayLike<number>): Vec3 {
    const px = this.positions[vertex * 3] ?? 0, py = this.positions[vertex * 3 + 1] ?? 0, pz = this.positions[vertex * 3 + 2] ?? 0;
    const out = { x: 0, y: 0, z: 0 };
    for (let k = 0; k < 4; k++) {
      const weight = this.weights[vertex * 4 + k] ?? 0, o = (this.joints[vertex * 4 + k] ?? 0) * 16;
      const e = (i: number): number => skin[o + i] ?? 0;
      out.x += (px * e(0) + py * e(4) + pz * e(8) + e(12)) * weight;
      out.y += (px * e(1) + py * e(5) + pz * e(9) + e(13)) * weight;
      out.z += (px * e(2) + py * e(6) + pz * e(10) + e(14)) * weight;
    }
    return out;
  }

  /** Finds a clip by name, ignoring case; also accepts names that end with it ("CharacterArmature|Walk"). */
  findClip(name: string): AnimationClip | undefined {
    const lower = name.toLowerCase();
    return this.clips.get(lower) ?? [...this.clips.values()].find((c) => c.name.toLowerCase().endsWith(lower));
  }
}
